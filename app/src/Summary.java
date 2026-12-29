package cn.jingzhi.ledger;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import org.json.*;
public final class Summary extends AppWidgetProvider {
 @Override public void onUpdate(Context c,AppWidgetManager manager,int[] ids){Schedule.refresh(c);}
 static void paint(Context c,JSONObject data,int pending){
   AppWidgetManager manager=AppWidgetManager.getInstance(c);if(manager==null)return;
   int[] ids=manager.getAppWidgetIds(new ComponentName(c,Summary.class));
   if(ids.length==0)return;
   RemoteViews views=new RemoteViews(c.getPackageName(),R.layout.summary);
   JSONObject prefs=data.optJSONObject("prefs");
   boolean show=prefs!=null&&prefs.optBoolean("widget")&&!prefs.optBoolean("hide");
   views.setTextViewText(R.id.sum,show?data.optString("summary","¥ —"):"¥ ••••••");
   views.setTextViewText(R.id.due,pending>0?"到期待办  "+pending+" 笔":"查看到期日历");
   views.setOnClickPendingIntent(R.id.panel,Schedule.open(c,"home"));
   views.setOnClickPendingIntent(R.id.due,Schedule.open(c,"cal"));
   manager.updateAppWidget(ids,views);
 }
}
