package cn.jingzhi.ledger;
import android.content.Context;
import android.security.keystore.*;
import android.util.AtomicFile;
import java.security.KeyStore;
import javax.crypto.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

final class Vault {
 static final String ALIAS="JingZhi.Local.v2";
 static final int MAX=16000000;
 private static SecretKey key(boolean create) throws Exception {
    KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
    if(store.containsAlias(ALIAS)) return (SecretKey)store.getKey(ALIAS,null);
    if(!create) throw new IOException();
    KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
    g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
       .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
    return g.generateKey();
 }
 static AtomicFile file(Context c,boolean undo){return new AtomicFile(new File(c.getNoBackupFilesDir(),undo?"previous.bin":"ledger.bin"));}
 static boolean present(AtomicFile f){return f.getBaseFile().exists()||new File(f.getBaseFile()+".bak").exists();}
 static synchronized void checkDevice(Context c)throws Exception{
    // A separate temporary file. Never replace the user's ledger or rollback copy.
    SecretKey k=key(!present(file(c,false)));
    File test=File.createTempFile("ledger-check-", ".bin", c.getNoBackupFilesDir());
    try {
      byte[] sample="自检样本 1024.50".getBytes(StandardCharsets.UTF_8);
      byte[] enc=Sealed.encrypt(sample,k,Sealed.MAGIC);
      try(FileOutputStream stream=new FileOutputStream(test)){stream.write(enc);}
      byte[] restored=Sealed.decrypt(java.nio.file.Files.readAllBytes(test.toPath()),k,8);
      if(!java.util.Arrays.equals(sample,restored))throw new IOException();
    }finally{test.delete();}
 }
 static synchronized String read(Context c,boolean undo)throws Exception{
    AtomicFile f=file(c,undo);
    if(!present(f))return "";
    byte[] raw=Sealed.decrypt(f.readFully(),key(false),8);
    return new String(raw,StandardCharsets.UTF_8);
 }
 static void write(AtomicFile f,byte[] b)throws Exception{
    FileOutputStream out=f.startWrite();
    try {out.write(b);f.finishWrite(out);}catch(Exception e){f.failWrite(out);throw e;}
 }
 static synchronized void save(Context c,String s,boolean rollback)throws Exception{
    byte[] raw=s.getBytes(StandardCharsets.UTF_8);
    if(raw.length>MAX)throw new IOException();
    JSONObject doc=new JSONObject(s);
    if(doc.getInt("version")!=2 || doc.optJSONArray("items")==null)throw new IOException();
    AtomicFile f=file(c,false);
    boolean old=present(f);
    byte[] enc=Sealed.encrypt(raw,key(!old),Sealed.MAGIC);
    if(rollback && old) write(file(c,true),f.readFully());
    write(f,enc);
    if(!java.util.Arrays.equals(enc,f.readFully()))throw new IOException();
 }
}
