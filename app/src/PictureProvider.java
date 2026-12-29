package cn.jingzhi.ledger;

import android.app.Activity;
import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import java.io.*;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

/** Only explicitly shared PNGs can be read through this unexported provider.
 * Each grant is for one random URI. No account data, original files or writes. */
public final class PictureProvider extends ContentProvider {
    static final String AUTH="cn.jingzhi.ledger.pictures";
    static final long LIFE_MS=30*60*1000L;
    private static final String PATTERN="[0-9a-f]{32}\\.png";
    private static final String PNG="image/png";

    static byte[] png(String encoded) throws IOException {
        if(encoded==null||encoded.length()>12000000||encoded.length()<40)throw new IOException();
        byte[] raw=Base64.decode(encoded,Base64.NO_WRAP);
        BitmapFactory.Options o=new BitmapFactory.Options();
        o.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(raw,0,raw.length,o);
        if(!PNG.equals(o.outMimeType)||o.outWidth<1||o.outWidth>1080||o.outHeight<1||
           o.outHeight>8192||raw.length<20||raw[0]!=(byte)137||raw[1]!=80||raw[2]!=78||raw[3]!=71)
            throw new IOException();
        return raw;
    }
    static String name(){
        return "资产总览_"+LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss_SSS"))+".png";
    }
    static void write(ContentResolver resolver,Uri uri,byte[] data)throws IOException {
        try(OutputStream out=resolver.openOutputStream(uri,"w")){
            if(out==null)throw new IOException();
            out.write(data);out.flush();
        }
    }
    static void gallery(Context c,byte[] data)throws IOException {
        ContentResolver resolver=c.getContentResolver();
        ContentValues v=new ContentValues();
        v.put(MediaStore.Images.Media.DISPLAY_NAME,name());
        v.put(MediaStore.Images.Media.MIME_TYPE,PNG);
        v.put(MediaStore.Images.Media.RELATIVE_PATH,Environment.DIRECTORY_PICTURES+"/资产总览");
        v.put(MediaStore.Images.Media.IS_PENDING,1);
        Uri uri=resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY),v);
        if(uri==null)throw new IOException();
        boolean done=false;
        try {
            write(resolver,uri,data);
            v.clear();v.put(MediaStore.Images.Media.IS_PENDING,0);
            if(resolver.update(uri,v,null,null)<1)throw new IOException();
            done=true;
        }finally{
            if(!done)try{resolver.delete(uri,null,null);}catch(Exception ignored){}
        }
    }
    static void pickDestination(Activity a,int request) {
        Intent choose=new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType(PNG)
            .putExtra(Intent.EXTRA_TITLE,name()).putExtra(Intent.EXTRA_LOCAL_ONLY,true)
            .putExtra(DocumentsContract.EXTRA_INITIAL_URI,DocumentsContract.buildDocumentUri(
                "com.android.externalstorage.documents","primary:"+Environment.DIRECTORY_PICTURES));
        a.startActivityForResult(choose,request);
    }

    private static File folder(Context c){return new File(c.getCacheDir(),"shared-photos");}
    private static boolean expired(File f){
        long age=System.currentTimeMillis()-f.lastModified();
        return age<0||age>=LIFE_MS;
    }
    static void cleanup(Context c){
        File[] list=folder(c).listFiles();
        if(list!=null)for(File f:list)if(f.getName().matches(PATTERN)&&expired(f))f.delete();
    }
    static Intent share(Context c,byte[] bytes)throws IOException{
        File dir=folder(c);
        if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException();
        cleanup(c);
        String name=UUID.randomUUID().toString().replace("-","")+".png";
        File f=new File(dir,name);
        if(!f.createNewFile())throw new IOException();
        try(FileOutputStream out=new FileOutputStream(f)){
            out.write(bytes);out.flush();
        }catch(IOException e){f.delete();throw e;}
        Uri u=new Uri.Builder().scheme(ContentResolver.SCHEME_CONTENT).authority(AUTH).appendPath(name).build();
        // If Android kills the process, the read path still checks the time and startup purges expired files.
        new Handler(Looper.getMainLooper()).postDelayed(()->{
            try{c.revokeUriPermission(u,Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(RuntimeException ignored){}
            f.delete();
        },LIFE_MS);
        Intent action=new Intent(Intent.ACTION_SEND).setType(PNG)
            .putExtra(Intent.EXTRA_STREAM,u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        action.setClipData(ClipData.newRawUri("资产总览",u));
        return Intent.createChooser(action,"分享资产总览");
    }
    private File file(Uri uri){
        if(uri==null||!AUTH.equals(uri.getAuthority())||uri.getPathSegments().size()!=1)return null;
        String name=uri.getLastPathSegment();
        if(name==null||!name.matches(PATTERN))return null;
        File f=new File(folder(getContext()),name);
        if(!f.isFile())return null;
        if(expired(f)){f.delete();return null;}
        return f;
    }
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri uri){return PNG;}
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        if(!"r".equals(mode))throw new FileNotFoundException();
        File f=file(uri);if(f==null)throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f,ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri uri,String[] projection,String where,String[] args,String sort){
        String[] columns=projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;
        MatrixCursor result=new MatrixCursor(columns);
        File f=file(uri);if(f==null)return result;
        MatrixCursor.RowBuilder r=result.newRow();
        for(String col:columns){
            if(OpenableColumns.DISPLAY_NAME.equals(col))r.add("资产总览.png");
            else if(OpenableColumns.SIZE.equals(col))r.add(f.length());
            else if(MediaStore.MediaColumns.MIME_TYPE.equals(col))r.add(PNG);
            else r.add(null);
        }
        return result;
    }
    @Override public Uri insert(Uri u,ContentValues values){throw new UnsupportedOperationException();}
    @Override public int update(Uri u,ContentValues values,String sel,String[] a){throw new UnsupportedOperationException();}
    @Override public int delete(Uri u,String sel,String[] a){throw new UnsupportedOperationException();}
}
