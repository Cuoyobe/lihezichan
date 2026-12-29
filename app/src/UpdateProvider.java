package cn.jingzhi.ledger;

import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
import java.util.UUID;

/** One read-only URI grant per verified installer. No ledger or backup paths. */
public final class UpdateProvider extends ContentProvider {
    private static final String AUTH=Release.APP+".updates";
    private static final String MIME="application/vnd.android.package-archive";
    private static final String NAME="[0-9]{1,8}-[a-f0-9]{32}\\.apk";
    private static File folder(Context c) { return new File(c.getCacheDir(),"apk-updates"); }
    private static boolean expired(File f) {
        long age=System.currentTimeMillis()-f.lastModified();
        return age<0 || age>24*60*60*1000L;
    }
    static void cleanup(Context c) {
        File[] files=folder(c).listFiles();
        if (files==null) return;
        try {
            int current=c.getPackageManager().getPackageInfo(c.getPackageName(),0).versionCode;
            for (File f:files) {
                String name=f.getName();
                if (name.matches(NAME) && (expired(f) || Integer.parseInt(name.split("-")[0])<=current)) f.delete();
            }
        } catch (Exception ignored) {}
    }
    static File create(Context c,int code) throws IOException {
        File dir=folder(c);
        if (!dir.isDirectory()&&!dir.mkdirs()) throw new IOException();
        File f=new File(dir,code+"-"+UUID.randomUUID().toString().replace("-","")+".apk");
        if (!f.createNewFile()) throw new IOException();
        return f;
    }
    static Intent installer(File f) throws IOException {
        if (!f.isFile() || !f.getName().matches(NAME) || expired(f)) throw new IOException();
        Uri uri=new Uri.Builder().scheme("content").authority(AUTH).appendPath(f.getName()).build();
        Intent i=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,MIME)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri("立核资产更新",uri));
        return i;
    }
    private File resolve(Uri u) {
        if (u==null || !AUTH.equals(u.getAuthority()) || u.getPathSegments().size()!=1) return null;
        String name=u.getLastPathSegment();
        if (name==null || !name.matches(NAME)) return null;
        File f=new File(folder(getContext()),name);
        return f.isFile()&&!expired(f)?f:null;
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { return MIME; }
    @Override public ParcelFileDescriptor openFile(Uri u,String mode) throws FileNotFoundException {
        File f=resolve(u);
        if (f==null||!"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f,ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri u,String[] columns,String where,String[] args,String sort) {
        if (columns==null) columns=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor cursor=new MatrixCursor(columns);
        File f=resolve(u);
        if (f==null) return cursor;
        MatrixCursor.RowBuilder row=cursor.newRow();
        for (String col:columns) {
            if (OpenableColumns.DISPLAY_NAME.equals(col)) row.add("lihezichan.apk");
            else if (OpenableColumns.SIZE.equals(col)) row.add(f.length());
            else row.add(null);
        }
        return cursor;
    }
    @Override public Uri insert(Uri uri,ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri,ContentValues v,String sel,String[] args) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri,String sel,String[] args) { throw new UnsupportedOperationException(); }
}
