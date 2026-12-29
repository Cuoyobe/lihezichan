package cn.jingzhi.ledger;
import android.app.*;
import android.content.*;
import android.os.Build;
import java.time.*;
import java.util.*;
import org.json.*;

public final class Schedule extends BroadcastReceiver {
 static final String CHANNEL="ledger_due_v2";
 static NotificationManager manager(Context c){return c.getSystemService(NotificationManager.class);}
 static void channel(Context c) {
   NotificationChannel ch=new NotificationChannel(CHANNEL,"到期与备份提醒",NotificationManager.IMPORTANCE_DEFAULT);
   ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
   manager(c).createNotificationChannel(ch);
 }
 static boolean allowed(Context c){
   NotificationChannel ch=manager(c).getNotificationChannel(CHANNEL);
   return manager(c).areNotificationsEnabled() && (ch==null||ch.getImportance()!=0);
 }
 static PendingIntent open(Context c,String target){
   Intent i=new Intent(c,Main.class).setAction(target).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
   return PendingIntent.getActivity(c,target.hashCode(),i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
 }
 static void send(Context c,int id,String title,String text,String route){
   Notification n=new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.notice).setColor(0xFF9B743A)
    .setContentIntent(open(c,route)).setContentTitle(title).setContentText(text).setOnlyAlertOnce(true)
    .setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).build();
   manager(c).notify(id,n);
 }
 static synchronized void refresh(Context c){
   try {
     channel(c);
     String raw=Vault.read(c,false);
     JSONObject state=raw.isEmpty()?new JSONObject():new JSONObject(raw);
     JSONObject p=state.optJSONObject("prefs");
     if(p==null){Summary.paint(c,state,0);return;}
     SharedPreferences meta=c.getSharedPreferences("schedule2",0);
     ZonedDateTime now=ZonedDateTime.now();
     LocalDate today=now.toLocalDate();
     LocalTime clock=LocalTime.parse(p.optString("time","09:00"));
     boolean notifications=allowed(c);
     JSONArray days=p.getJSONArray("days"),items=state.getJSONArray("items");
     ArrayList<Integer> offsets=new ArrayList<>();
     for(int j=0;j<days.length();j++)offsets.add(days.getInt(j));
     Set<String> old=meta.getStringSet("seen",Collections.emptySet());
     Set<String> seen=new HashSet<>();
     int urgent=0,count=0;
     for(int i=0;i<items.length();i++){
        JSONObject row=items.getJSONObject(i);
        String ds=row.optString("due");
        if(!"live".equals(row.optString("status"))||ds.isEmpty())continue;
        LocalDate d=LocalDate.parse(ds);
        if(!d.isAfter(today.plusDays(3)))urgent++;
        String threshold=ReminderPlan.reached(d,offsets,now.toLocalDateTime(),clock);
        String k=row.getString("id")+"_"+ds+"_"+threshold;
        if(old.contains(k))seen.add(k);
        else if(notifications&&p.optBoolean("notify",true)&&!threshold.isEmpty()){count++;seen.add(k);}
     }
     Summary.paint(c,state,urgent);
     if(count>0)send(c,41,"资产到期提醒","有 "+count+" 笔记录需要关注，点击查看日历。","cal");
     else if(!p.optBoolean("notify",true)||!old.equals(seen))manager(c).cancel(41);
     SharedPreferences.Editor ed=meta.edit().putStringSet("seen",seen);
     long backed=meta.getLong("backup",0);
     LocalDate from=backed==0?LocalDate.parse(state.getString("created")):Instant.ofEpochMilli(backed).atZone(now.getZone()).toLocalDate();
     boolean needBackup=p.optBoolean("backup",true)&&items.length()>0&&!from.plusDays(30).isAfter(today);
     if(needBackup&&notifications&&meta.getLong("asked",0)+2592000000L<=System.currentTimeMillis()){
       send(c,42,"该备份账本了","请将加密副本保存在另一台设备上。","backup");
       ed.putLong("asked",System.currentTimeMillis());
     }else if(!needBackup)manager(c).cancel(42);
     ed.apply();
     AlarmManager alarms=c.getSystemService(AlarmManager.class);
     PendingIntent pi=PendingIntent.getBroadcast(c,27,new Intent(c,Schedule.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
     alarms.cancel(pi);
     if(p.optBoolean("notify",true)||p.optBoolean("backup",true)){
       long t=ReminderPlan.next(now,clock).toInstant().toEpochMilli();
       alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,t,pi);
     }
   }catch(Exception unavailable){ /* A locked user profile is checked again when opened. */ }
 }
 @Override public void onReceive(final Context c,Intent i){
    final PendingResult r=goAsync();
    new Thread(()->{try{
       if(Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction()))UpdateProvider.cleanup(c);
       refresh(c.getApplicationContext());
    }finally{r.finish();}}).start();
 }
}
