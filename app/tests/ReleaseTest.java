package cn.jingzhi.ledger;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.nio.file.*;

/** Local checks by default. Optional --online validates GitHub's live metadata and APK with the app transport. */
public final class ReleaseTest {
    static final String SHA="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    interface Attempt { void run() throws Exception; }
    static void reject(Attempt fn) throws Exception {
        try { fn.run(); throw new AssertionError("should reject"); }
        catch (Release.Invalid expected) {}
    }
    public static void main(String[] args) throws Exception {
        Release r=new Release(Release.APP,20100,"2.1.0",3,SHA,"");
        assert r.newerThan(20002)&&!r.newerThan(20100)&&!r.newerThan(20101);
        assert r.apkUrl().endsWith("/v2.1.0/lihezichan-2.1.0.apk");
        reject(()->new Release("other.app",20100,"2.1.0",3,SHA,""));
        reject(()->new Release(Release.APP,20101,"2.1.0",3,SHA,""));
        reject(()->new Release(Release.APP,20100,"2.1.0",Release.MAX_APK+1,SHA,""));
        reject(()->new Release(Release.APP,20100,"2.1.0",3,"bad",""));
        Release.allow(new URL(r.apkUrl()));
        Release.allow(new URL("https://release-assets.githubusercontent.com/test"));
        for(String url:new String[]{"http://github.com/Cuoyobe/lihezichan/releases/",
                "https://github.com/other/lihezichan/releases/", "https://github.com.example.org/",
                "https://user@github.com/Cuoyobe/lihezichan/releases/","https://github.com:8443/Cuoyobe/lihezichan/releases/"})
            reject(()->Release.allow(new URL(url)));
        Release.Fetch f=new Release.Fetch();
        ByteArrayOutputStream data=new ByteArrayOutputStream();
        f.copy(new ByteArrayInputStream("abc".getBytes()),data,r,n->{assert n==100;});
        assert data.toString().equals("abc");
        for(String bad:new String[]{"","a","abcd","adc"})
            reject(()->f.copy(new ByteArrayInputStream(bad.getBytes()),data,r,null));
        reject(()->f.copy(new ByteArrayInputStream(new byte[16385]),data,null,null));
        f.cancel();
        try { f.copy(new ByteArrayInputStream("abc".getBytes()),data,r,null); throw new AssertionError(); }
        catch(InterruptedIOException expected) {}
        System.out.println("PASS: version, URL, size, digest, truncated or changed file, cancellation");
        if (args.length==6 && "--online".equals(args[0])) {
            Release official=new Release(Release.APP,Integer.parseInt(args[1]),args[2],Integer.parseInt(args[3]),args[4],"");
            Release.Fetch connection=new Release.Fetch();
            String online=connection.latest().trim();
            assert online.equals(Files.readString(Path.of(args[5]),StandardCharsets.UTF_8).trim());
            File tmp=File.createTempFile("lihe-check-",".apk");
            try {connection.download(official,tmp,null);} finally {tmp.delete();}
            System.out.println("PASS: latest release metadata & downloaded APK "+official.name);
        }
    }
}
