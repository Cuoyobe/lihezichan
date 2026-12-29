package cn.jingzhi.ledger;
import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.io.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.*;

public final class Main extends Activity {
 private WebView view;
 private AppUpdates updates;
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private volatile String route="";
 private final AtomicBoolean busy=new AtomicBoolean(false);
 private volatile String task="",payload="";
 private volatile char[] secret;
 private static final int PICK=33;
 private static final int SAVE_PICTURE=34;
 private byte[] pendingPhoto;
 private static final String XLSX="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
 private static byte[] readAll(InputStream in,int cap)throws IOException{
    try(InputStream src=in;ByteArrayOutputStream dest=new ByteArrayOutputStream()){
        byte[] block=new byte[8192];int n;
        while((n=src.read(block))!=-1){if(dest.size()+n>cap)throw new IOException();dest.write(block,0,n);}
        return dest.toByteArray();
    }
 }
 private String destination(Intent i){
    String key=i.getAction();
    return ("cal".equals(key)||"backup".equals(key)||"home".equals(key))?key:"";
 }
 @Override public void onCreate(Bundle b){
    super.onCreate(b);
    updates=new AppUpdates(this);
    worker.execute(()->{
        PictureProvider.cleanup(getApplicationContext());
        UpdateProvider.cleanup(getApplicationContext());
    });
    route=destination(getIntent());
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    if(Build.VERSION.SDK_INT>=30)getWindow().setDecorFitsSystemWindows(false);
    view=new WebView(this);
    view.setBackgroundColor(0xff0b2139);
    android.widget.FrameLayout container=new android.widget.FrameLayout(this);
    container.addView(view,new android.widget.FrameLayout.LayoutParams(-1,-1));
    if(Build.VERSION.SDK_INT>=30){
       View root=getWindow().getDecorView();
       root.setBackgroundColor(0xff0b2139);
       container.setOnApplyWindowInsetsListener((v,insets)->{
         android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
         v.setPadding(i.left,i.top,i.right,i.bottom);return WindowInsets.CONSUMED;
       });
    }
    WebSettings s=view.getSettings();
    s.setJavaScriptEnabled(true);s.setAllowContentAccess(false);s.setAllowFileAccess(false);
    s.setBlockNetworkLoads(true);s.setCacheMode(WebSettings.LOAD_NO_CACHE);s.setSaveFormData(false);
    s.setGeolocationEnabled(false);s.setDomStorageEnabled(false);s.setBuiltInZoomControls(false);
    s.setJavaScriptCanOpenWindowsAutomatically(false);
    if(Build.VERSION.SDK_INT>=33)s.setAlgorithmicDarkeningAllowed(false);
    view.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
    view.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
      @Override public boolean shouldOverrideUrlLoading(WebView v,String url){return true;}
      @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));}
    });
    view.addJavascriptInterface(new Bridge(),"Device");
    setContentView(container);
    Schedule.channel(this);
    try {
      String html=new String(readAll(getAssets().open("index.html"),2400000),StandardCharsets.UTF_8);
      view.loadDataWithBaseURL("https://ledger.invalid/",html,"text/html","UTF-8",null);
    } catch(Exception e){finish();}
 }
 @Override public void onBackPressed(){
    if(busy.get())return;
    view.evaluateJavascript("window.goBack && window.goBack()",flag->{if(!"true".equals(flag))moveTaskToBack(true);});
 }
 @Override public void onNewIntent(Intent i){super.onNewIntent(i);route=destination(i);signal("resume","");}
 @Override public void onResume(){
    super.onResume();
    worker.execute(()->Schedule.refresh(getApplicationContext()));
    signal("resume","");
 }
 @Override public void onConfigurationChanged(android.content.res.Configuration cfg){
    super.onConfigurationChanged(cfg);signal("theme","");
 }
 @Override public void onDestroy(){
    updates.stop();
    pendingPhoto=null;
    worker.shutdown();
    if(view!=null){view.removeJavascriptInterface("Device");view.destroy();view=null;}
    super.onDestroy();
 }
 void signal(String what,String data){
    runOnUiThread(()->{if(view!=null&&!isDestroyed()){
       String js="window.receive && window.receive("+JSONObject.quote(what)+","+JSONObject.quote(data)+")";
       view.evaluateJavascript(js,null);
    }});
 }
 void ask(){
    if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
       requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},70);
    }else if(!Schedule.allowed(this)){
       try{startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));}catch(Exception e){signal("error","请在手机设置中开启通知");}
    }else signal("permission","");
 }
 @Override public void onRequestPermissionsResult(int req,String[] names,int[] results){
    super.onRequestPermissionsResult(req,names,results);
    worker.execute(()->Schedule.refresh(getApplicationContext()));
    signal("permission","");
 }
 public final class Bridge {
    @JavascriptInterface public void update(String action,int id){
        runOnUiThread(()->updates.command(action,id));
    }
    @JavascriptInterface public boolean canInstall(){
        return getPackageManager().canRequestPackageInstalls();
    }
    @JavascriptInterface public boolean reduceMotion(){
        return Settings.Global.getFloat(getContentResolver(),Settings.Global.ANIMATOR_DURATION_SCALE,1f)==0;
    }
    @JavascriptInterface public boolean picture(String op,String png){
        if(!("save".equals(op)||"share".equals(op))||!busy.compareAndSet(false,true))return false;
        worker.execute(()->{
            try{
                byte[] bytes=PictureProvider.png(png);
                if("share".equals(op)){
                    Intent chooser=PictureProvider.share(getApplicationContext(),bytes);
                    runOnUiThread(()->{
                        if(isFinishing()||isDestroyed())return;
                        try{startActivity(chooser);photoDone("");}
                        catch(RuntimeException err){photoDone("无法打开分享面板，请先保存到相册");}
                    });
                }else if(Build.VERSION.SDK_INT>=29){
                    PictureProvider.gallery(getApplicationContext(),bytes);
                    photoDone("已保存到相册「立核资产」");
                }else{
                    runOnUiThread(()->{
                        if(isFinishing()||isDestroyed())return;
                        pendingPhoto=bytes;
                        try{PictureProvider.pickDestination(Main.this,SAVE_PICTURE);}
                        catch(RuntimeException err){photoDone("无法选择保存位置");}
                    });
                }
            }catch(Exception e){photoDone("图片导出失败，请检查可用空间后重试");}
        });
        return true;
    }
    @JavascriptInterface public String load(boolean previous){
       try{return Vault.read(Main.this,previous);}catch(Exception error){return "ERROR";}
    }
    @JavascriptInterface public String route(){String r=Main.this.route;Main.this.route="";return r;}
    @JavascriptInterface public boolean dark(){return (getResources().getConfiguration().uiMode & 48)==32;}
    @JavascriptInterface public boolean allowed(){return Schedule.allowed(Main.this);}
    @JavascriptInterface public void permit(){runOnUiThread(()->ask());}
    @JavascriptInterface public void diagnose(){
       worker.execute(()->{
          ArrayList<String> result=new ArrayList<>();
          try{Vault.checkDevice(Main.this);result.add("本机密钥和加密文件读写通过");}
          catch(Exception e){result.add("本机密钥或存储不可用，暂勿录入");}
          try{
            byte[] sample="offline test".getBytes(StandardCharsets.UTF_8);
            char[] token=UUID.randomUUID().toString().toCharArray();
            byte[] blob=Sealed.pack(sample,token);
            if(!Arrays.equals(sample,Sealed.unpack(blob,token)))throw new IOException();
            result.add("备份加解密通过");
          }catch(Exception e){result.add("备份加解密失败");}
          try{
             LinkedHashMap<String,List<List<String>>> data=new LinkedHashMap<>();
             data.put("自检",Collections.singletonList(Arrays.asList("测试","12.00")));
             if(!Workbook.read(Workbook.create(data)).equals(data.get("自检")))throw new IOException();
             result.add("Excel 读写通过");
          }catch(Exception e){result.add("Excel 读写失败");}
          try {
             if(Schedule.allowed(Main.this)){
                Schedule.send(Main.this,43,"立核资产自检","这是一条本地测试通知，不涉及任何账目。","home");
                result.add("已请求发送测试通知，请查看通知栏");
             }else result.add("系统通知未授权，应用内提醒可用");
          }catch(Exception e){result.add("未能发出测试通知");}
          signal("diagnosis",String.join("；",result));
       });
    }
    @JavascriptInterface public void settings(){runOnUiThread(()->{
       try{startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));}
       catch(Exception e){signal("error","请在手机设置中开启通知");}
    });}
    @JavascriptInterface public long lastBackup(){return getSharedPreferences("schedule2",0).getLong("backup",0);}
    @JavascriptInterface public boolean previous(){return Vault.present(Vault.file(Main.this,true));}
    @JavascriptInterface public boolean save(String data,boolean rollback){
       try{
          Vault.save(Main.this,data,rollback);
          if(rollback)getSharedPreferences("schedule2",0).edit().remove("seen").remove("backup").remove("asked").apply();
          worker.execute(()->Schedule.refresh(getApplicationContext()));return true;
       }catch(Exception e){return false;}
    }
    @JavascriptInterface public boolean file(String kind,String body,String pw){
       if(!Arrays.asList("backup","restore","excel","import","template","year").contains(kind)||!busy.compareAndSet(false,true))return false;
       task=kind;payload=body;secret=pw.toCharArray();
       runOnUiThread(()->{
         try{
           boolean input=kind.equals("restore")||kind.equals("import"),locked=kind.equals("restore")||kind.equals("backup");
           Intent i=new Intent(input?Intent.ACTION_OPEN_DOCUMENT:Intent.ACTION_CREATE_DOCUMENT);
           i.addCategory(Intent.CATEGORY_OPENABLE);
           i.setType(input?"*/*":locked?"application/octet-stream":XLSX);
           i.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
           String title=locked?"立核资产_加密备份":kind.equals("template")?"立核资产_导入模板":kind.equals("year")?"立核资产_年度报告":"立核资产_明细";
           if(!input)i.putExtra(Intent.EXTRA_TITLE,title+"_"+java.time.LocalDate.now()+(locked?".jzb":".xlsx"));
           startActivityForResult(i,PICK);
         }catch(Exception err){end("error","未找到系统文件选择器");}
       });return true;
    }
 }
 private void end(String tag,String msg){
    if(secret!=null)Arrays.fill(secret,'\0');
    task="";payload="";secret=null;busy.set(false);signal(tag,msg);
 }
 private void photoDone(String message){
    pendingPhoto=null;busy.set(false);signal("photo",message);
 }
 private byte[] workbook(String data)throws Exception{
    LinkedHashMap<String,List<List<String>>> sheets=new LinkedHashMap<>();
    JSONArray root=new JSONArray(data);
    for(int i=0;i<root.length();i++){
       JSONObject sh=root.getJSONObject(i);List<List<String>> items=new ArrayList<>();
       JSONArray rows=sh.getJSONArray("rows");
       for(int j=0;j<rows.length();j++){
          JSONArray cells=rows.getJSONArray(j);List<String> row=new ArrayList<>();
          for(int n=0;n<cells.length();n++)row.add(cells.optString(n,""));
          items.add(row);
       }sheets.put(sh.getString("name"),items);
    }
    return Workbook.create(sheets);
 }
 @Override public void onActivityResult(int request,int code,Intent data){
    super.onActivityResult(request,code,data);
    if(request==SAVE_PICTURE){
       final byte[] bytes=pendingPhoto;
       if(code!=RESULT_OK){photoDone("");return;}
       final Uri uri=data==null?null:data.getData();
       if(bytes==null||uri==null||!"content".equals(uri.getScheme())){
          photoDone("请重新选择图片保存位置");return;
       }
       worker.execute(()->{
          try {PictureProvider.write(getContentResolver(),uri,bytes);photoDone("图片已保存到所选位置");}
          catch(Exception error){photoDone("图片保存失败，请检查保存位置或可用空间");}
       });
       return;
    }
    if(request!=PICK)return;
    if(code!=RESULT_OK||data==null||data.getData()==null){end("cancel","");return;}
    Uri file=data.getData();
    if(!busy.get()||!"content".equals(file.getScheme())){end("error","请重新选择本地文件");return;}
    worker.execute(()->{
       try{
          ContentResolver cr=getContentResolver();
          if(task.equals("restore")||task.equals("import")){
            byte[] raw=readAll(cr.openInputStream(file),Vault.MAX+128);
            if(task.equals("restore")){
              String s=new String(Sealed.unpack(raw,secret),StandardCharsets.UTF_8);
              if(new JSONObject(s).getInt("version")!=2)throw new IOException();
              end("restore",s);
            }else end("import",new JSONArray(Workbook.read(raw)).toString());
          }else{
             boolean backup=task.equals("backup");
             byte[] bytes=backup?Sealed.pack(payload.getBytes(StandardCharsets.UTF_8),secret):workbook(payload);
             try(OutputStream os=cr.openOutputStream(file,"wt")){os.write(bytes);os.flush();}
             if(backup){
               getSharedPreferences("schedule2",0).edit().putLong("backup",System.currentTimeMillis()).apply();
               Schedule.refresh(getApplicationContext());
             }
             end("ok",backup?"加密备份已保存":"Excel 文件已保存");
          }
       }catch(Exception e){end("error",task.equals("restore")?"备份密码不正确、版本不兼容或文件损坏":task.equals("import")?"请使用无公式的 .xlsx 模板，每次最多 5000 行":"文件写入失败，请检查可用空间和保存位置");}
    });
 }
}
