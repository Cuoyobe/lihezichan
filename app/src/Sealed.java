package cn.jingzhi.ledger;
import javax.crypto.*;
import javax.crypto.spec.*;
import java.security.*;
import java.util.Arrays;
import java.nio.charset.StandardCharsets;

final class Sealed {
    static final byte[] MAGIC = "JZLEDG02".getBytes(StandardCharsets.US_ASCII);
    private static SecretKey derive(char[] password,byte[] salt) throws Exception {
        PBEKeySpec spec=new PBEKeySpec(password,salt,600000,256);
        try {
            byte[] key=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            SecretKey out=new SecretKeySpec(key,"AES");
            Arrays.fill(key,(byte)0);
            return out;
        } finally { spec.clearPassword(); }
    }
    static byte[] encrypt(byte[] bytes,SecretKey key,byte[] header) throws Exception {
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key);
        cipher.updateAAD(header);
        byte[] nonce=cipher.getIV(), body=cipher.doFinal(bytes);
        if(nonce.length!=12)throw new GeneralSecurityException();
        byte[] out=Arrays.copyOf(header,header.length+12+body.length);
        System.arraycopy(nonce,0,out,header.length,12);
        System.arraycopy(body,0,out,header.length+12,body.length);
        return out;
    }
    static byte[] decrypt(byte[] bytes,SecretKey key,int head) throws Exception {
        if(bytes.length<head+28)throw new GeneralSecurityException();
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,bytes,head,12));
        cipher.updateAAD(bytes,0,head);
        return cipher.doFinal(bytes,head+12,bytes.length-head-12);
    }
    static byte[] pack(byte[] bytes,char[] pw) throws Exception {
        byte[] salt=new byte[16];new SecureRandom().nextBytes(salt);
        byte[] head=Arrays.copyOf(MAGIC,24);
        System.arraycopy(salt,0,head,8,16);
        return encrypt(bytes,derive(pw,salt),head);
    }
    static byte[] unpack(byte[] bytes,char[] pw) throws Exception {
        if(bytes.length<52||!Arrays.equals(MAGIC,Arrays.copyOf(bytes,8)))throw new GeneralSecurityException();
        return decrypt(bytes,derive(pw,Arrays.copyOfRange(bytes,8,24)),24);
    }
}
