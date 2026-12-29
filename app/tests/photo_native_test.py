"""Run the unchanged PictureProvider in a desktop JVM with a test ContentResolver and a real PNG.
Android UI, OS access control and the share chooser require separate device tests."""
import os,sys,tempfile,subprocess,shutil
from pathlib import Path
root=Path(__file__).resolve().parent.parent
jdk=root.parent/'work/toolchain/java/jdk-17.0.21.1+2'
def jdkcmd(s):
    p=Path(os.getenv('JZ_JDK',jdk if jdk.exists() else os.getenv('JAVA_HOME','.')))/'bin'/(s+('.exe' if os.name=='nt' else ''))
    return str(p) if p.exists() else shutil.which(s)
image=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root.parent/'work/picNormal.png'
stubs={
'android.net.Uri':"""
public class Uri {
 public String auth,part;
 public String getAuthority(){return auth;}
 public java.util.List<String> getPathSegments(){return java.util.Arrays.asList(part.split("/"));}
 public String getLastPathSegment(){return part;}
 public static class Builder {
  Uri u=new Uri();
  public Builder scheme(String s){return this;}
  public Builder authority(String s){u.auth=s;return this;}
  public Builder appendPath(String s){u.part=s;return this;}
  public Uri build(){return u;}
 }
}""",
'android.graphics.BitmapFactory':"""
public class BitmapFactory {
 public static class Options {public String outMimeType; public int outWidth,outHeight; public boolean inJustDecodeBounds;}
 public static void decodeByteArray(byte[] b,int a,int len,Options o) throws IOException {
    java.awt.image.BufferedImage i=javax.imageio.ImageIO.read(new ByteArrayInputStream(b));
    if(i!=null){o.outMimeType="image/png";o.outWidth=i.getWidth();o.outHeight=i.getHeight();}
 }
}""",
'android.app.Activity':'public class Activity {public void startActivityForResult(Intent i,int req){}}',
'android.content.ContentValues':'public class ContentValues extends java.util.HashMap<String,Object> {}',
'android.content.ContentProvider':"""
public abstract class ContentProvider {
 public Context ctx;
 public Context getContext(){return ctx;}
 public abstract boolean onCreate();
 public abstract Uri insert(Uri u,ContentValues v);
 public abstract String getType(Uri uri);
 public abstract ParcelFileDescriptor openFile(Uri u,String m)throws FileNotFoundException;
 public abstract android.database.Cursor query(Uri u,String[] p,String w,String[] a,String s);
 public abstract int delete(Uri u,String s,String[] a);
 public abstract int update(Uri u,ContentValues v,String s,String[] a);
}""",
'android.content.Context':"""
public class Context {
 public File cache;
 public ContentResolver cr=new ContentResolver();
 public File getCacheDir(){return cache;}
 public ContentResolver getContentResolver(){return cr;}
 public void revokeUriPermission(Uri u,int flags){}
}""",
'android.content.ContentResolver':"""
public class ContentResolver {
 public static final String SCHEME_CONTENT="content";
 public ByteArrayOutputStream out;
 public boolean published,deleted,fail;
 public Uri insert(Uri u,ContentValues values){
    assert values.get("pending").equals(1);
    assert values.get("path").equals("Pictures/立核资产");
    assert values.get("mime").equals("image/png");
    assert values.get("display").toString().endsWith(".png");
    return new Uri();
 }
 public int update(Uri u,ContentValues v,String s,String[] a){
    assert v.get("pending").equals(0);assert out!=null && out.size()>0;
    published=true;return 1;
 }
 public int delete(Uri u,String s,String[] a){deleted=true;return 1;}
 public OutputStream openOutputStream(Uri u,String mode)throws IOException{
    assert "w".equals(mode);if(fail)throw new IOException("simulated full disk");out=new ByteArrayOutputStream();return out;
 }
}""",
'android.content.Intent':"""
public class Intent {
 public static final String ACTION_SEND="send",EXTRA_STREAM="stream",ACTION_CREATE_DOCUMENT="create",CATEGORY_OPENABLE="open",EXTRA_TITLE="name",EXTRA_LOCAL_ONLY="local";
 public static final int FLAG_GRANT_READ_URI_PERMISSION=1;
 public String action,mime;public Uri stream;public int flags;public ClipData clip;
 public Intent(String s){action=s;}
 public Intent addCategory(String s){return this;}
 public Intent setType(String s){mime=s;return this;}
 public Intent putExtra(String k,Object value){if(k.equals(EXTRA_STREAM))stream=(Uri)value;return this;}
 public Intent addFlags(int f){flags|=f;return this;}
 public void setClipData(ClipData c){clip=c;}
 public static Intent createChooser(Intent i,String s){return i;}
}""",
'android.content.ClipData':'public class ClipData {public Uri uri;public static ClipData newRawUri(String s,Uri u){ClipData c=new ClipData();c.uri=u;return c;}}',
'android.os.Environment':'public class Environment {public static final String DIRECTORY_PICTURES="Pictures";}',
'android.os.Looper':'public class Looper {public static Looper getMainLooper(){return new Looper();}}',
'android.os.Handler':'public class Handler {public Handler(Looper l){} public void postDelayed(Runnable task,long ms){assert ms==1800000L;}}',
'android.os.ParcelFileDescriptor':"""
public class ParcelFileDescriptor {public File f;public static final int MODE_READ_ONLY=1;
 public static ParcelFileDescriptor open(File f,int m){assert m==MODE_READ_ONLY;ParcelFileDescriptor p=new ParcelFileDescriptor();p.f=f;return p;}
}""",
'android.database.Cursor':'public interface Cursor {}',
'android.database.MatrixCursor':"""
public class MatrixCursor implements Cursor {public MatrixCursor(String[] columns){} public RowBuilder newRow(){return new RowBuilder();}
 public static class RowBuilder {public void add(Object o){}}
}""",
'android.provider.DocumentsContract':'public class DocumentsContract {public static final String EXTRA_INITIAL_URI="initial";public static Uri buildDocumentUri(String who,String where){return new Uri();}}',
'android.provider.MediaStore':"""
public class MediaStore {
 public static final String VOLUME_EXTERNAL_PRIMARY="primary";
 public static class MediaColumns {public static final String MIME_TYPE="mime";}
 public static class Images {public static class Media extends MediaColumns {
    public static final String IS_PENDING="pending",RELATIVE_PATH="path",DISPLAY_NAME="display";
    public static Uri getContentUri(String s){return new Uri();}
 }}
}""",
'android.provider.OpenableColumns':'public class OpenableColumns {public static final String DISPLAY_NAME="display",SIZE="size";}',
'android.util.Base64':'public class Base64 {public static final int NO_WRAP=2;public static byte[] decode(String s,int flags){return java.util.Base64.getDecoder().decode(s);}}',
'cn.jingzhi.ledger.ProviderCheck':"""
import java.nio.file.*;
import java.util.Arrays;
public class ProviderCheck {
 static void denied(PictureProvider p,Uri u,String m)throws Exception{
    try{p.openFile(u,m);throw new AssertionError("unexpected access");}catch(FileNotFoundException expected){}
 }
 public static void main(String[] args)throws Exception{
    Context c=new Context();c.cache=new File(args[0]);
    PictureProvider p=new PictureProvider();p.ctx=c;
    byte[] b=Files.readAllBytes(Paths.get(args[1]));
    assert Arrays.equals(PictureProvider.png(java.util.Base64.getEncoder().encodeToString(b)),b);
    try{PictureProvider.png("AA==");throw new AssertionError();}catch(IOException expected){}
    assert !c.cr.published;
    Intent sh=PictureProvider.share(c,b);Uri u=sh.stream;
    assert !c.cr.published && c.cr.out==null;
    assert sh.clip.uri==u && sh.flags==Intent.FLAG_GRANT_READ_URI_PERMISSION && sh.action.equals("send") && sh.mime.equals("image/png");
    assert PictureProvider.AUTH.equals(u.auth);
    File f=p.openFile(u,"r").f;assert Arrays.equals(Files.readAllBytes(f.toPath()),b);
    denied(p,u,"w");denied(p,u,"rw");
    denied(p,new Uri.Builder().authority(PictureProvider.AUTH).appendPath("../ledger").build(),"r");
    assert !PictureProvider.share(c,b).stream.part.equals(u.part);
    assert f.setLastModified(System.currentTimeMillis()-PictureProvider.LIFE_MS-2000);
    denied(p,u,"r");assert !f.exists();
    PictureProvider.gallery(c,b);
    assert c.cr.published && !c.cr.deleted && Arrays.equals(c.cr.out.toByteArray(),b);
    c.cr=new ContentResolver();c.cr.fail=true;
    try{PictureProvider.gallery(c,b);throw new AssertionError();}catch(IOException expected){}
    assert c.cr.deleted && !c.cr.published;
    System.out.println("PASS: JVM + mock Android services. Share PNG bytes, per-share URI, read-only, expiry, gallery publish and rollback.");
 }
}"""
}
with tempfile.TemporaryDirectory() as tmp:
    d=Path(tmp)
    assert image.is_file(), 'Run node tests/rendercheck.cjs first or provide a PNG path'
    for name,src in stubs.items():
        pkg,basename=name.rsplit('.',1)
        (d/(basename+'.java')).write_text('package '+pkg+';\nimport android.net.Uri;import android.content.*;import android.os.*;import java.io.*;\n'+src,encoding='utf8')
    subprocess.run([jdkcmd('javac'),'-encoding','UTF-8','-d',d,root/'src/PictureProvider.java',*d.glob('*.java')],check=True)
    subprocess.run([jdkcmd('java'),'-Djava.awt.headless=true','-ea','-cp',d,'cn.jingzhi.ledger.ProviderCheck',d,image],check=True)
