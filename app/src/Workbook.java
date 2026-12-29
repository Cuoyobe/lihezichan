package cn.jingzhi.ledger;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.*;
import org.w3c.dom.*;
import javax.xml.parsers.*;

final class Workbook {
 private static final String SS="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
 private static final String DOC="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
 private static final String REL="http://schemas.openxmlformats.org/package/2006/relationships";
 static String esc(String s){return s.replaceAll("[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f]","").replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;");}
 static void entry(ZipOutputStream z,String name,String body)throws IOException {
    z.putNextEntry(new ZipEntry(name));
    z.write(("<?xml version=\"1.0\" encoding=\"UTF-8\"?>"+body).getBytes(StandardCharsets.UTF_8));
    z.closeEntry();
 }
 static String col(int i){return (i>=26?col(i/26-1):"")+(char)(65+i%26);}
 static byte[] create(LinkedHashMap<String,List<List<String>>> sheets)throws IOException{
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
    try(ZipOutputStream z=new ZipOutputStream(bytes)){
     String types="<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>";
     String wb="<workbook xmlns=\""+SS+"\" xmlns:r=\""+DOC+"\"><sheets>", links="<Relationships xmlns=\""+REL+"\">";
     entry(z,"_rels/.rels",links+"<Relationship Id=\"rId1\" Type=\""+DOC+"/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>");
     int id=0;
     for(Map.Entry<String,List<List<String>>> sheet:sheets.entrySet()){
        ++id;String path="worksheets/sheet"+id+".xml";
        wb+="<sheet name=\""+esc(sheet.getKey())+"\" sheetId=\""+id+"\" r:id=\"rId"+id+"\"/>";
        links+="<Relationship Id=\"rId"+id+"\" Type=\""+DOC+"/worksheet\" Target=\""+path+"\"/>";
        types+="<Override PartName=\"/xl/"+path+"\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>";
        StringBuilder xml=new StringBuilder("<worksheet xmlns=\""+SS+"\"><sheetViews><sheetView workbookViewId=\"0\"><pane ySplit=\"1\" topLeftCell=\"A2\" state=\"frozen\"/></sheetView></sheetViews><cols><col min=\"1\" max=\"40\" width=\"21\" customWidth=\"1\"/></cols><sheetData>");
        int row=0;
        for(List<String> fields:sheet.getValue()){
           xml.append("<row r=\"").append(++row).append("\">");int i=0;
           for(String value:fields){
             xml.append("<c r=\"").append(col(i++)).append(row);
             if(value.matches("-?(0|[1-9][0-9]{0,11})\\.[0-9]{2}"))xml.append("\" t=\"n\"><v>").append(value).append("</v></c>");
             else xml.append("\" t=\"inlineStr\"><is><t xml:space=\"preserve\">").append(esc(value)).append("</t></is></c>");
           }xml.append("</row>");
        }
        entry(z,"xl/"+path,xml.append("</sheetData></worksheet>").toString());
     }
     entry(z,"xl/workbook.xml",wb+"</sheets></workbook>");
     entry(z,"xl/_rels/workbook.xml.rels",links+"</Relationships>");
     entry(z,"[Content_Types].xml",types+"</Types>");
    }
    return bytes.toByteArray();
 }
 static Document xml(byte[] b)throws Exception{
    String s=new String(b,StandardCharsets.UTF_8);
    if(s.contains("<!")||s.indexOf('\0')>=0)throw new IOException();
    DocumentBuilderFactory f=DocumentBuilderFactory.newInstance();
    f.setNamespaceAware(true); f.setExpandEntityReferences(false);
    DocumentBuilder d=f.newDocumentBuilder();
    d.setEntityResolver((a,v)->{throw new org.xml.sax.SAXException("External reference");});
    return d.parse(new org.xml.sax.InputSource(new StringReader(s)));
 }
 static String field(Element e,String name){Node a=e.getElementsByTagNameNS("*",name).item(0);return a==null?"":a.getTextContent();}
 static List<List<String>> read(byte[] buf)throws Exception{
    byte[] sheet=null,dict=null;int total=0,nfiles=0;
    try(ZipInputStream z=new ZipInputStream(new ByteArrayInputStream(buf))){
      ZipEntry e;byte[] block=new byte[8192];
      while((e=z.getNextEntry())!=null){
       if(++nfiles>300)throw new IOException();
       String key=e.getName();
       boolean take=key.equals("xl/worksheets/sheet1.xml")||key.equals("xl/sharedStrings.xml");
       ByteArrayOutputStream raw=new ByteArrayOutputStream(); int n;
       while((n=z.read(block))!=-1){
         total+=n;
         if(total>24000000||raw.size()>8500000)throw new IOException();
         if(take)raw.write(block,0,n);
       }
       if(take){if(key.contains("sharedStrings"))dict=raw.toByteArray();else sheet=raw.toByteArray();}
      }
    }
    if(sheet==null)throw new IOException();
    List<String> shared=new ArrayList<>();
    if(dict!=null){
       NodeList list=xml(dict).getElementsByTagNameNS("*","si");
       for(int i=0;i<list.getLength();i++)shared.add(list.item(i).getTextContent());
    }
    List<List<String>> out=new ArrayList<>();
    NodeList rows=xml(sheet).getElementsByTagNameNS("*","row");
    if(rows.getLength()>5001)throw new IOException();
    for(int j=0;j<rows.getLength();j++){
       Element row=(Element)rows.item(j);
       NodeList cells=row.getElementsByTagNameNS("*","c");List<String> values=new ArrayList<>();
       for(int i=0;i<cells.getLength();i++){
          Element ce=(Element)cells.item(i);
          String ref=ce.getAttribute("r"), type=ce.getAttribute("t"), val=field(ce,"v");
          int ix=0;
          for(char a:ref.toCharArray()){if(a<'A'||a>'Z')break;ix=ix*26+a-64;if(ix>64)throw new IOException();}
          if(ix==0)ix=i+1;
          if(ix>64||ce.getElementsByTagNameNS("*","f").getLength()>0)throw new IOException();
          if(type.equals("s"))val=shared.get(Integer.parseInt(val));
          if(type.equals("inlineStr"))val=field(ce,"is");
          while(values.size()<ix)values.add("");
          if(val.length()>4096)throw new IOException();
          values.set(ix-1,val);
       }
       int idx=row.getAttribute("r").isEmpty()?j+1:Integer.parseInt(row.getAttribute("r"));
       if(idx<1||idx>5001)throw new IOException();
       while(out.size()<idx)out.add(new ArrayList<String>());
       out.set(idx-1,values);
    }
    return out;
 }
}
