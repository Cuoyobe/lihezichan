package cn.jingzhi.ledger;

import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import org.json.*;
import java.io.*;
import java.util.concurrent.*;

/** Commands run on the main thread. Only an explicit check/download contacts GitHub. */
final class AppUpdates {
    private final Main host;
    private final PackageManager pm;
    private final ExecutorService network=Executors.newSingleThreadExecutor();
    private Release.Fetch pending;
    private Release release;
    private File verified;
    private int request;
    private boolean handedOff;
    // Only accessed by the single network worker.
    private String catalogTag;

    AppUpdates(Main host) {
        this.host=host;
        pm=host.getPackageManager();
    }
    void stop() {
        cancel();
        network.shutdownNow();
    }
    private void cancel() {
        if (pending!=null) pending.cancel();
        pending=null;
        release=null;
        if (verified!=null && !handedOff) verified.delete();
        verified=null;
        handedOff=false;
    }
    void command(String action,int id) {
        if (host.isFinishing() || host.isDestroyed()) return;
        if ("check".equals(action)) {
            cancel();
            request=id;
            start(null);
            return;
        }
        if (id!=request) return;
        if ("cancel".equals(action)) { cancel(); return; }
        if (release==null || pending!=null) return;
        if ("download".equals(action) && verified==null) { start(release); return; }
        if (verified==null || !"install".equals(action)) return;
        try {
            if (!pm.canRequestPackageInstalls()) {
                Intent settings=new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:"+host.getPackageName()));
                host.startActivity(settings);
                return;
            }
            host.startActivity(UpdateProvider.installer(verified));
            handedOff=true;
            send("installer","");
        } catch (Exception e) {
            send("error","未能打开安装器。请检查安装权限或重新下载，保留原应用。");
        }
    }
    private void send(String state,String detail) {
        try {
            JSONObject m=new JSONObject().put("id",request).put("state",state).put("detail",detail);
            if (release!=null) m.put("version",release.name).put("size",release.size).put("notes",release.notes);
            host.signal("update",m.toString());
        } catch (JSONException impossible) { throw new IllegalStateException(impossible); }
    }
    private void start(Release selected) {
        Release.Fetch task=new Release.Fetch(this::locateAsset);
        pending=task;
        network.execute(()->{
            try {
                if (selected==null) check(task);
                else download(task,selected);
            } catch (Exception e) {
                String message=e instanceof Release.Invalid || e instanceof JSONException
                    ? "版本信息或安装包校验失败，已停止更新。"
                    : "无法完成更新。请检查 GitHub 连接和可用空间后重试。";
                host.runOnUiThread(()->{
                    if (pending!=task) return;
                    pending=null;
                    send("error",message);
                });
            }
        });
    }
    private long locateAsset(Release.Fetch task,Release selected) throws Exception {
        host.runOnUiThread(()->{ if (pending==task) send("retry","正在尝试 GitHub 备用入口…"); });
        JSONObject info=new JSONObject(task.catalog(selected));
        if (info.getBoolean("draft") || info.getBoolean("prerelease")) throw new Release.Invalid();
        String tag=info.getString("tag_name");
        if (selected==null) catalogTag=tag;
        else if (!tag.equals("v"+selected.name)) throw new Release.Invalid();
        String expected=selected==null?"update.json":selected.apkName();
        JSONArray files=info.getJSONArray("assets");
        for (int i=0;i<files.length();i++) {
            JSONObject file=files.getJSONObject(i);
            if (!expected.equals(file.getString("name"))) continue;
            long size=file.getLong("size");
            if (!"uploaded".equals(file.getString("state")) || size<=0 ||
                    (selected==null ? size>16384 : size!=selected.size)) throw new Release.Invalid();
            return file.getLong("id");
        }
        throw new Release.Invalid();
    }
    private void check(Release.Fetch task) throws Exception {
        catalogTag=null;
        JSONObject j=new JSONObject(task.latest());
        Release remote=new Release(j.getString("packageName"),j.getInt("versionCode"),j.getString("versionName"),
                j.getInt("size"),j.getString("sha256"),j.getString("notes"));
        if (catalogTag!=null && !catalogTag.equals("v"+remote.name)) throw new Release.Invalid();
        long local=code(pm.getPackageInfo(host.getPackageName(),0));
        host.runOnUiThread(()->{
            if (pending!=task) return;
            pending=null;
            if (remote.newerThan(local)) {
                release=remote;
                send("available","");
            } else send("current",remote.name);
        });
    }
    private void download(Release.Fetch task,Release selected) throws Exception {
        File temp=UpdateProvider.create(host,selected.code);
        boolean posted=false;
        try {
            task.download(selected,temp,pct->host.runOnUiThread(()->{
                if (pending==task) send("progress",String.valueOf(pct));
            }));
            task.check();
            verify(temp,selected);
            host.runOnUiThread(()->{
                if (pending!=task) { temp.delete(); return; }
                pending=null;
                verified=temp;
                send("ready","");
            });
            posted=true;
        } finally {
            if (!posted) temp.delete();
        }
    }
    private static long code(PackageInfo p) {
        return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;
    }
    private static Signature signer(PackageInfo p) throws Release.Invalid {
        Signature[] all;
        if (Build.VERSION.SDK_INT>=28) {
            if (p.signingInfo==null) throw new Release.Invalid();
            all=p.signingInfo.getApkContentsSigners();
        } else all=p.signatures;
        if (all==null || all.length!=1 || all[0]==null) throw new Release.Invalid();
        return all[0];
    }
    private void verify(File file,Release r) throws Exception {
        int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
        PackageInfo current=pm.getPackageInfo(host.getPackageName(),flags);
        PackageInfo next=pm.getPackageArchiveInfo(file.getAbsolutePath(),flags);
        if (next==null || !Release.APP.equals(next.packageName) || !current.packageName.equals(next.packageName)
                || !r.newerThan(code(current)) || code(next)!=r.code || !r.name.equals(next.versionName)
                || next.applicationInfo==null || next.applicationInfo.minSdkVersion>Build.VERSION.SDK_INT
                || !signer(current).equals(signer(next))) throw new Release.Invalid();
    }
}
