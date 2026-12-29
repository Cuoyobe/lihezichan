package cn.jingzhi.ledger;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.function.IntConsumer;
import javax.net.ssl.HttpsURLConnection;

/** No WebView, accounts or Android storage here. Only GETs to the project's releases. */
final class Release {
    static final String APP = "cn.jingzhi.ledger";
    static final String ROOT = "https://github.com/Cuoyobe/lihezichan/releases/";
    static final String API = "https://api.github.com/repos/Cuoyobe/lihezichan/releases/";
    static final int MAX_APK = 64 * 1024 * 1024;
    static final class Invalid extends IOException {
        Invalid() { super("Invalid release"); }
    }
    final int code, size;
    final String name, hash, notes;

    Release(String pkg, int code, String name, int size, String hash, String notes) throws Invalid {
        if (!APP.equals(pkg) || !name.matches("[1-9][0-9]{0,3}\\.(0|[1-9][0-9]?)\\.(0|[1-9][0-9]?)")
                || size <= 0 || size > MAX_APK || !hash.matches("[0-9a-f]{64}") || notes.length() > 2000)
            throw new Invalid();
        String[] v = name.split("\\.");
        if (code != Integer.parseInt(v[0])*10000 + Integer.parseInt(v[1])*100 + Integer.parseInt(v[2]))
            throw new Invalid();
        this.code = code;
        this.name = name;
        this.size = size;
        this.hash = hash;
        this.notes = notes;
    }

    boolean newerThan(long installed) { return code > installed; }
    String apkName() { return "lihezichan-"+name+".apk"; }
    String apkUrl() { return ROOT+"download/v"+name+"/"+apkName(); }

    static void allow(URL url) throws Invalid {
        String host = url.getHost().toLowerCase(Locale.ROOT);
        boolean github = host.equals("github.com") && url.getPath().startsWith("/Cuoyobe/lihezichan/releases/");
        boolean api = host.equals("api.github.com") && url.getPath().matches(
                "/repos/Cuoyobe/lihezichan/releases/(latest|tags/v[0-9]{1,4}\\.[0-9]{1,2}\\.[0-9]{1,2}|assets/[1-9][0-9]{0,18})");
        if (!"https".equals(url.getProtocol()) || url.getUserInfo()!=null ||
                (url.getPort()!=-1 && url.getPort()!=443) ||
                !(github || api || host.equals("release-assets.githubusercontent.com") ||
                  host.equals("objects.githubusercontent.com") || host.equals("github-releases.githubusercontent.com")))
            throw new Invalid();
    }

    // Use only the numeric ID from the repository's official API. Never follow a URL from release metadata.
    interface AssetLookup { long locate(Fetch task, Release selected) throws Exception; }
    static final class Fetch {
        private final AssetLookup fallback;
        Fetch() { this(null); }
        Fetch(AssetLookup fallback) { this.fallback=fallback; }
        private volatile boolean cancelled;
        private volatile HttpsURLConnection active;
        void cancel() {
            cancelled = true;
            HttpsURLConnection c = active;
            if (c!=null) new Thread(c::disconnect).start();
        }
        void check() throws InterruptedIOException {
            if (cancelled || Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
        }
        static boolean retryable(IOException e) {
            return e instanceof SocketTimeoutException || e instanceof SocketException ||
                    e instanceof UnknownHostException || e instanceof EOFException;
        }
        private String alternate(IOException error,Release selected) throws Exception {
            check();
            if (fallback==null || !retryable(error)) throw error;
            long id=fallback.locate(this,selected);
            check();
            if (id<=0) throw new Invalid();
            return API+"assets/"+id;
        }
        private String text(String url) throws Exception {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            get(url,buffer,null,null);
            return buffer.toString(StandardCharsets.UTF_8.name());
        }
        String catalog(Release selected) throws Exception {
            return text(API+(selected==null?"latest":"tags/v"+selected.name));
        }
        String latest() throws Exception {
            try { return text(ROOT+"latest/download/update.json"); }
            catch(IOException e) { return text(alternate(e,null)); }
        }
        void download(Release release, File dest, IntConsumer progress) throws Exception {
            try { save(release.apkUrl(),release,dest,progress); }
            catch(IOException e) { save(alternate(e,release),release,dest,progress); }
        }
        private void save(String url,Release release,File dest,IntConsumer progress) throws Exception {
            try (FileOutputStream out = new FileOutputStream(dest)) {
                get(url,out,release,progress);
                out.getFD().sync();
            }
        }
        private void get(String link, OutputStream out, Release release, IntConsumer progress) throws Exception {
            URL url = new URL(link);
            for (int i=0; i<6; i++) {
                allow(url);
                HttpsURLConnection c=(HttpsURLConnection)url.openConnection();
                active=c;
                try {
                    check();
                    c.setUseCaches(false);
                    c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(8000);
                    c.setReadTimeout(12000);
                    if (url.getHost().equals("api.github.com"))
                        c.setRequestProperty("Accept",url.getPath().contains("/assets/")?
                            "application/octet-stream":"application/vnd.github+json");
                    c.setRequestProperty("User-Agent","LiheAssets-Android");
                    c.setRequestProperty("Accept-Encoding","identity");
                    c.setRequestProperty("Cache-Control","no-cache");
                    int status=c.getResponseCode();
                    if (status==301||status==302||status==303||status==307||status==308) {
                        String next=c.getHeaderField("Location");
                        if (next==null) throw new Invalid();
                        url=new URL(url,next);
                        continue;
                    }
                    if (status==408 || status==429 || status>=500) throw new SocketException("GitHub HTTP "+status);
                    if (status!=200) throw new IOException("GitHub HTTP "+status);
                    long length=c.getContentLengthLong();
                    int limit=link.startsWith(API)&&!link.startsWith(API+"assets/")?131072:16384;
                    if (length>0 && (release==null?length>limit:length!=release.size)) throw new Invalid();
                    try (InputStream in=c.getInputStream()) { copy(in,out,release,progress,limit); }
                    return;
                } finally {
                    active=null;
                    c.disconnect();
                }
            }
            throw new Invalid();
        }
        void copy(InputStream in, OutputStream out, Release release, IntConsumer progress) throws Exception {
            copy(in,out,release,progress,16384);
        }
        private void copy(InputStream in, OutputStream out, Release release, IntConsumer progress,int limit) throws Exception {
            int cap=release==null?limit:release.size, total=0, last=-1;
            MessageDigest digest=MessageDigest.getInstance("SHA-256");
            byte[] block=new byte[16384];
            int n;
            while ((n=in.read(block))!=-1) {
                check();
                total+=n;
                if (total>cap) throw new Invalid();
                digest.update(block,0,n);
                out.write(block,0,n);
                int pct=(int)(100L*total/cap);
                if (pct!=last && progress!=null) progress.accept(pct);
                last=pct;
            }
            check();
            if (release==null) return;
            StringBuilder sha=new StringBuilder();
            for (byte b:digest.digest()) sha.append(String.format(Locale.ROOT,"%02x",b&255));
            if (total!=cap || !sha.toString().equals(release.hash)) throw new Invalid();
        }
    }
}
