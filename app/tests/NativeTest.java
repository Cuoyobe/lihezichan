package cn.jingzhi.ledger;
import java.time.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.crypto.*;
public final class NativeTest {
 static void expect(boolean ok){if(!ok)throw new AssertionError();}
 public static void main(String[] args)throws Exception{
   byte[] raw="{\"version\":2,\"备注\":\"账本 12.35 附注\"}".getBytes(StandardCharsets.UTF_8);
   char[] pass="测试密钥-Ab123456".toCharArray();
   byte[] encoded=Sealed.pack(raw,pass);
   expect(Arrays.equals(raw,Sealed.unpack(encoded,pass)));
   try{Sealed.unpack(encoded,"incorrect".toCharArray());throw new AssertionError();}catch(AEADBadTagException expected){}
   encoded[30]^=1;
   try{Sealed.unpack(encoded,pass);throw new AssertionError();}catch(AEADBadTagException expected){}
   KeyGenerator gen=KeyGenerator.getInstance("AES");gen.init(256);
   SecretKey key=gen.generateKey();
   expect(Arrays.equals(raw,Sealed.decrypt(Sealed.encrypt(raw,key,Sealed.MAGIC),key,8)));
   System.out.println("PASS: local encryption primitives, backup roundtrip, wrong password, changed file");
   LocalDate date=LocalDate.of(2026,1,2); LocalTime time=LocalTime.of(9,0);
   List<Integer> early=Arrays.asList(30,7,3,0);
   expect(ReminderPlan.reached(date,early,date.minusDays(3).atTime(8,59),time).equals("2025-12-26"));
   expect(ReminderPlan.reached(date,early,date.minusDays(3).atTime(9,0),time).equals("2025-12-30"));
   expect(ReminderPlan.reached(date,early,date.plusDays(3).atTime(10,0),time).equals("2026-01-02"));
   expect(ReminderPlan.reached(date,List.of(3),date.minusDays(4).atTime(10,0),time).isEmpty());
   ZonedDateTime now=ZonedDateTime.of(date,time,ZoneId.of("Asia/Shanghai"));
   expect(ReminderPlan.next(now,time).equals(now.plusDays(1)));
   System.out.println("PASS: five calendar boundary and catch-up rules");
   LinkedHashMap<String,List<List<String>>> data=new LinkedHashMap<>();
   data.put("资产负债",List.of(List.of("分类","资产","金额","备注"),List.of("现金","测试 & 核对","120.45","=1+2")));
   data.put("汇总",List.of(List.of("净资产","120.45")));
   byte[] file=Workbook.create(data);
   expect(Workbook.read(file).equals(data.get("资产负债")));
   Files.write(Path.of(args[0],"trial.xlsx"),file);
   var other=Workbook.read(Files.readAllBytes(Path.of(args[0],"external.xlsx")));
   expect(other.get(1).get(1).equals("活期账户"));expect(other.get(1).get(3).equals("人民币"));
   try{Workbook.read(new byte[]{3,4,5});throw new AssertionError();}catch(java.io.IOException expected){}
   System.out.println("PASS: Excel output, sparse external workbook input, invalid file rejection");
 }
}
