package com.renaxdrums.metronome.qa;

import android.app.Activity;
import android.app.Instrumentation;
import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.WebView;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;
import org.json.*;

/** Separate test APK. Never included in the application distributed to users. */
public final class Probe extends Instrumentation {
  private volatile Activity activity;
  private volatile WebView web;
  private boolean done;
  @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }
  private WebView find(View view) {
    if (view instanceof WebView) return (WebView)view;
    if (view instanceof ViewGroup) for (int i=0;i<((ViewGroup)view).getChildCount();i++) {
      WebView found=find(((ViewGroup)view).getChildAt(i)); if(found!=null)return found;
    }
    return null;
  }
  private Intent intent() {
    return new Intent().setClassName("com.renaxdrums.metronome","com.renaxdrums.metronome.MainActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
  }
  private void bind(Activity current) {
    if(current.getClass().getName().equals("com.renaxdrums.metronome.MainActivity")) {
      activity=current;web=find(current.getWindow().getDecorView());
    }
  }
  @Override public void callActivityOnCreate(Activity current,Bundle state) {
    super.callActivityOnCreate(current,state);bind(current);
  }
  @Override public void callActivityOnResume(Activity current) {
    super.callActivityOnResume(current);bind(current);
  }
  @Override public void callActivityOnDestroy(Activity current) {
    if(current==activity)web=null;
    super.callActivityOnDestroy(current);
  }
  private void launch() {
    startActivitySync(intent());
    if(web==null)throw new IllegalStateException("Target activity has no WebView");
  }
  private Object evaluate(String script) throws Exception {
    long deadline=SystemClock.uptimeMillis()+25000;
    while(SystemClock.uptimeMillis()<deadline) {
      final WebView target=web;
      if(target==null){SystemClock.sleep(50);continue;}
      final String[] value=new String[1];final CountDownLatch latch=new CountDownLatch(1);
      runOnMainSync(()->{
        if(target!=web||activity.isDestroyed()){latch.countDown();return;}
        target.evaluateJavascript(script,result->{value[0]=result;latch.countDown();});
      });
      while(SystemClock.uptimeMillis()<deadline&&target==web&&!latch.await(100,TimeUnit.MILLISECONDS)){}
      if(target!=web)continue;
      if(latch.getCount()!=0)break;
      return value[0]==null?JSONObject.NULL:new JSONTokener(value[0]).nextValue();
    }
    throw new TimeoutException("WebView JavaScript callback timed out");
  }
  private void pointer(int x,int y) {
    long t=SystemClock.uptimeMillis();
    MotionEvent down=MotionEvent.obtain(t,t,MotionEvent.ACTION_DOWN,x,y,0);
    down.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);
    try {
      // Queue DOWN without waiting for WebView dispatch: synchronous DOWN can
      // block past the long-press timeout under emulator rendering load.
      // UP remains synchronous; tapCss still requires the actual trusted click.
      if(!getUiAutomation().injectInputEvent(down,false))throw new IllegalStateException("Pointer down rejected");
      SystemClock.sleep(60);
      MotionEvent up=MotionEvent.obtain(t,SystemClock.uptimeMillis(),MotionEvent.ACTION_UP,x,y,0);
      up.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);
      try {
        if(!getUiAutomation().injectInputEvent(up,true))throw new IllegalStateException("Pointer up rejected");
      } finally { up.recycle(); }
    } finally { down.recycle(); }
  }
  private String nativeTapTrace() {
    try { return String.valueOf(evaluate("JSON.stringify(window.__qaNativeTapTrace)")); }
    catch(Exception error) { return "unavailable ("+error.getClass().getSimpleName()+")"; }
  }
  private void visualReady() throws Exception {
    final WebView target=web;final CountDownLatch latch=new CountDownLatch(1);
    runOnMainSync(()->target.postVisualStateCallback(0,new WebView.VisualStateCallback(){@Override public void onComplete(long id){target.invalidate();latch.countDown();}}));
    if(!latch.await(5,TimeUnit.SECONDS))throw new TimeoutException("WebView visual state timed out");
    SystemClock.sleep(100);
  }
  // The keyboard is an Android window, not a DOM hit-test surface.
  private JSONObject nativeInputGeometry() throws Exception {
    final int[] g=new int[6];
    runOnMainSync(()->{
      android.view.WindowInsets insets=web.getRootWindowInsets();
      if(insets==null)throw new IllegalStateException("Missing native window insets");
      int[] location=new int[2];web.getLocationOnScreen(location);
      g[0]=location[0];g[1]=location[1];g[2]=web.getWidth();g[3]=web.getHeight();
      g[4]=insets.isVisible(android.view.WindowInsets.Type.ime())?1:0;
      g[5]=activity.getWindowManager().getCurrentWindowMetrics().getBounds().bottom-
        insets.getInsets(android.view.WindowInsets.Type.ime()).bottom;
    });
    return new JSONObject().put("left",g[0]).put("top",g[1]).put("width",g[2]).put("height",g[3])
      .put("imeVisible",g[4]!=0).put("imeTop",g[5]);
  }
  private boolean hideVisibleIme() {
    final boolean[] requested={false};
    runOnMainSync(()->{
      android.view.WindowInsets insets=web.getRootWindowInsets();
      if(insets!=null&&insets.isVisible(android.view.WindowInsets.Type.ime())){
        android.view.WindowInsetsController controller=web.getWindowInsetsController();
        if(controller==null)throw new IllegalStateException("Missing native insets controller");
        controller.hide(android.view.WindowInsets.Type.ime());requested[0]=true;
      }
    });
    return requested[0];
  }
  private boolean sameTouchGeometry(JSONObject a,JSONObject b) {
    for(String key:new String[]{"x","y","w","h","vw","vh","vx","vy"})
      if(!(Math.abs(a.optDouble(key)-b.optDouble(key))<.5))return false;
    return a.optBoolean("hit")==b.optBoolean("hit")&&a.optBoolean("visible")==b.optBoolean("visible");
  }
  // Autofocusing a dialog field can asynchronously move its buttons as the
  // native IME animates. Require sustained stability before the one real tap.
  private JSONObject settleInputDialog(String selector,String expected,String expression) throws Exception {
    String valid="(()=>{const e=document.querySelector("+selector+"),d=e?.closest('dialog[open]'),i=d?.querySelector('input');return !!(d&&i&&i.value==="+JSONObject.quote(expected)+"&&!e.disabled)})()";
    long deadline=SystemClock.uptimeMillis()+20000,stableSince=0;
    boolean hideRequested=false;
    JSONObject previous=null,previousNative=null,r=null,n=null;
    while(SystemClock.uptimeMillis()<deadline){
      if(!Boolean.TRUE.equals(evaluate(valid)))throw new IllegalStateException("Input dialog changed before confirmation");
      r=new JSONObject((String)evaluate(expression));n=nativeInputGeometry();
      long now=SystemClock.uptimeMillis();
      if(previous==null||!sameTouchGeometry(previous,r)||!previousNative.toString().equals(n.toString()))stableSince=now;
      previous=r;previousNative=n;
      if(now-stableSince>=1200&&r.optDouble("w")>0&&r.optDouble("h")>0&&r.optBoolean("visible")){
        double screenY=n.getInt("top")+r.getDouble("y")*n.getInt("width")/r.getDouble("w");
        boolean coveredByIme=n.getBoolean("imeVisible")&&screenY>=n.getInt("imeTop");
        if(coveredByIme&&!hideRequested){
          // Use the Android IME controller, never Back (which could cancel the dialog).
          hideRequested=hideVisibleIme();previous=null;visualReady();
        }else if(!coveredByIme&&(!hideRequested||!n.getBoolean("imeVisible"))&&r.optBoolean("hit")){
          r.put("nativeGeometry",n).put("imeDismissed",hideRequested);return r;
        }
      }
      SystemClock.sleep(100);
    }
    throw new TimeoutException("Input dialog touch target/insets did not settle: css="+r+", native="+n+", IME hide requested="+hideRequested);
  }
  private void nodes(AccessibilityNodeInfo node,JSONArray list,int depth) throws Exception {
    if(node==null||depth>40||list.length()>2000)return;
    if(node.isVisibleToUser()) {
      Rect r=new Rect();node.getBoundsInScreen(r);
      list.put(new JSONObject().put("package",String.valueOf(node.getPackageName())).put("text",String.valueOf(node.getText())).put("desc",String.valueOf(node.getContentDescription())).put("id",String.valueOf(node.getViewIdResourceName())).put("class",String.valueOf(node.getClassName())).put("clickable",node.isClickable()).put("x",r.centerX()).put("y",r.centerY()).put("w",r.width()).put("h",r.height()));
    }
    for(int i=0;i<node.getChildCount();i++){AccessibilityNodeInfo child=node.getChild(i);try{nodes(child,list,depth+1);}finally{if(child!=null)child.recycle();}}
  }
  private boolean nativeFile(AccessibilityNodeInfo n,String filename) {
    if(n==null)return false;
    String text=String.valueOf(n.getText()),desc=String.valueOf(n.getContentDescription());
    if(text.equals(filename)||desc.equals("Preview the file "+filename)) {
      AccessibilityNodeInfo target=n;
      if(desc.equals("Preview the file "+filename)&&n.getParent()!=null)target=n.getParent();
      for(int i=0;i<6&&target!=null;i++) {
        if(target.isClickable())return target.performAction(AccessibilityNodeInfo.ACTION_CLICK);
        target=target.getParent();
      }
    }
    for(int i=0;i<n.getChildCount();i++)if(nativeFile(n.getChild(i),filename))return true;
    return false;
  }
  private Object command(JSONObject q) throws Exception {
    String action=q.getString("action");
    if(action.equals("declaredPermissions")){JSONArray result=new JSONArray();String[] permissions=activity.getPackageManager().getPackageInfo(activity.getPackageName(),android.content.pm.PackageManager.GET_PERMISSIONS).requestedPermissions;if(permissions!=null)for(String permission:permissions)result.put(permission);return result;}
    if(action.equals("exportCacheCount")){File[] files=activity.getCacheDir().listFiles((dir,name)->name.startsWith("renax-export-"));return files==null?0:files.length;}
    if(action.equals("keepScreenOn")){final boolean[] keep=new boolean[1];runOnMainSync(()->keep[0]=(activity.getWindow().getAttributes().flags&android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)!=0);return keep[0];}
    if(action.equals("refreshPort")){runOnMainSync(()->{try{java.lang.reflect.Method m=activity.getClass().getDeclaredMethod("installPort");m.setAccessible(true);m.invoke(activity);}catch(Exception e){throw new RuntimeException(e);}});return true;}
    if(action.equals("nativeFile"))return nativeFile(getUiAutomation().getRootInActiveWindow(),q.getString("filename"));
    if(action.equals("eval"))return evaluate(q.getString("script"));
    if(action.equals("tap")){pointer(q.getInt("x"),q.getInt("y"));return true;}
    if(action.equals("dragCss")) {
      String from=JSONObject.quote(q.getString("source")),to=JSONObject.quote(q.getString("target"));
      evaluate("(()=>{document.querySelector("+from+").scrollIntoView({block:'nearest',behavior:'instant'});return true})()");visualReady();
      JSONObject r=new JSONObject((String)evaluate("JSON.stringify((()=>{const a=document.querySelector("+from+").getBoundingClientRect(),b=document.querySelector("+to+").getBoundingClientRect();return {x:a.x+a.width/2,y:a.y+a.height/2,tx:b.x+b.width/2,ty:b.bottom-3,w:innerWidth}})())"));
      int[] location=new int[2];runOnMainSync(()->web.getLocationOnScreen(location));double scale=web.getWidth()/r.getDouble("w");
      float x=location[0]+(float)(r.getDouble("x")*scale),y=location[1]+(float)(r.getDouble("y")*scale),tx=location[0]+(float)(r.getDouble("tx")*scale),ty=location[1]+(float)(r.getDouble("ty")*scale);
      long down=SystemClock.uptimeMillis();MotionEvent event=MotionEvent.obtain(down,down,MotionEvent.ACTION_DOWN,x,y,0);event.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);getUiAutomation().injectInputEvent(event,true);event.recycle();SystemClock.sleep(400);
      for(int step=1;step<=20;step++){float f=step/20f;event=MotionEvent.obtain(down,SystemClock.uptimeMillis(),MotionEvent.ACTION_MOVE,x+(tx-x)*f,y+(ty-y)*f,0);event.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);getUiAutomation().injectInputEvent(event,true);event.recycle();SystemClock.sleep(25);}
      event=MotionEvent.obtain(down,SystemClock.uptimeMillis(),MotionEvent.ACTION_UP,tx,ty,0);event.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);getUiAutomation().injectInputEvent(event,true);event.recycle();SystemClock.sleep(200);return true;
    }
    if(action.equals("revealWorkspaceTab")) {
      String mode=JSONObject.quote(q.getString("mode"));
      String geometry="JSON.stringify((()=>{const rail=document.getElementById('workspaceNav'),tab=Array.from(rail.querySelectorAll('button')).find(e=>e.dataset.workspace==="+mode+");if(!tab)throw Error('Missing workspace tab');const r=rail.getBoundingClientRect(),t=tab.getBoundingClientRect(),left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),y=t.y+t.height/2,x=t.x+t.width/2;return {left,right,y,w:innerWidth,direction:x<left+2?-1:x>right-2?1:0,railHit:rail.contains(document.elementFromPoint((left+right)/2,y))}})())";
      for(int attempt=0;attempt<4;attempt++){
        JSONObject g=new JSONObject((String)evaluate(geometry));
        int direction=g.getInt("direction");if(direction==0)return true;
        if(!g.getBoolean("railHit"))throw new IllegalStateException("Workspace rail is covered");
        int[] location=new int[2];runOnMainSync(()->web.getLocationOnScreen(location));
        double scale=web.getWidth()/g.getDouble("w");
        double left=g.getDouble("left"),right=g.getDouble("right"),span=right-left;
        float from=location[0]+(float)((left+span*(direction>0?.80:.20))*scale);
        float to=location[0]+(float)((left+span*(direction>0?.25:.75))*scale);
        float y=location[1]+(float)(g.getDouble("y")*scale);
        long started=SystemClock.uptimeMillis();
        for(int step=0;step<=12;step++){
          int type=step==0?MotionEvent.ACTION_DOWN:step==12?MotionEvent.ACTION_UP:MotionEvent.ACTION_MOVE;
          MotionEvent event=MotionEvent.obtain(started,SystemClock.uptimeMillis(),type,from+(to-from)*step/12f,y,0);
          event.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);
          try{if(!getUiAutomation().injectInputEvent(event,true))throw new IllegalStateException("Workspace swipe rejected");}
          finally{event.recycle();}
          SystemClock.sleep(25);
        }
        SystemClock.sleep(450);
        visualReady();
      }
      if(new JSONObject((String)evaluate(geometry)).getInt("direction")==0)return true;
      throw new IllegalStateException("Workspace tab still outside the rail: "+q.getString("mode"));
    }
    if(action.equals("tapCss")) {
      String selector=JSONObject.quote(q.getString("selector"));
      if(q.optBoolean("scroll",true))evaluate("(()=>{const e=document.querySelector("+selector+");if(e)e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});return true})()");
      visualReady();
      String expression="JSON.stringify((()=>{const e=document.querySelector("+selector+");if(!e)return {h:0,hit:false};const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,w:innerWidth,h:r.height,vw:window.visualViewport?.width??innerWidth,vh:window.visualViewport?.height??innerHeight,vx:window.visualViewport?.offsetLeft??0,vy:window.visualViewport?.offsetTop??0,hit:!!hit&&(e===hit||e.contains(hit)),visible:getComputedStyle(e).visibility!=='hidden',obstruction:hit?hit.outerHTML.slice(0,160):'outside viewport'}})())";
      boolean inputDialog=q.has("dialogValue");
      JSONObject r=null;
      int[] location=new int[2];
      double scale=0;
      if(!inputDialog){
        Object encoded=evaluate(expression);
        if(!(encoded instanceof String))throw new IllegalStateException("Touch target unavailable");
        r=new JSONObject((String)encoded);long deadline=SystemClock.uptimeMillis()+2500;
        while(r.optDouble("h")>0&&(!r.optBoolean("hit")||!r.optBoolean("visible"))&&SystemClock.uptimeMillis()<deadline){SystemClock.sleep(100);Object next=evaluate(expression);if(!(next instanceof String))break;r=new JSONObject((String)next);}
        if(r.optDouble("h")<=0||!r.optBoolean("visible"))throw new IllegalStateException("Touch target is hidden: "+q.getString("selector"));
        if(!r.optBoolean("hit"))throw new IllegalStateException("Touch target is covered: "+q.getString("selector")+" by "+r.optString("obstruction"));
        // Require a settled hit box, as a real tap must not land on the old pane.
        for(int i=0;i<10;i++){SystemClock.sleep(100);JSONObject next=new JSONObject((String)evaluate(expression));boolean stable=Math.abs(next.optDouble("x")-r.optDouble("x"))<.5&&Math.abs(next.optDouble("y")-r.optDouble("y"))<.5&&next.optBoolean("hit");r=next;if(stable)break;if(i==9)throw new IllegalStateException("Touch target is moving: "+q.getString("selector"));}
        runOnMainSync(()->web.getLocationOnScreen(location));
        scale=web.getWidth()/r.getDouble("w");
      }
      int count=q.optInt("count",1),interval=q.optInt("intervalMs",250);
      boolean acknowledge=count>1||q.optBoolean("ack",false);
      if(count<1||count>10||interval<100||interval>1500)throw new IllegalArgumentException("Invalid native tap series");
      if(inputDialog&&(count!=1||!acknowledge))throw new IllegalArgumentException("Input dialogs require one acknowledged native tap");
      // A synchronous OS injection does not acknowledge a WebView click. Wait
      // for each actual trusted click before the next gesture. Layout is read
      // again below; a compositor barrier here can itself exceed the app's
      // two-second tap reset. Never manufacture or retry a missing native tap.
      if(acknowledge)evaluate("(()=>{const e=document.querySelector("+selector+");window.__qaNativeTapCount=0;window.__qaNativeTapTrace=[];window.__qaNativeTapAck=event=>{const hit=event.composedPath().includes(e);if(event.isTrusted){__qaNativeTapTrace.push({type:event.type,hit,time:event.timeStamp,x:event.clientX,y:event.clientY,target:event.target?.id||event.target?.nodeName});if(__qaNativeTapTrace.length>12)__qaNativeTapTrace.shift();if(event.type==='click'&&hit)__qaNativeTapCount++}};for(const type of ['pointerdown','pointerup','pointercancel','click','contextmenu'])window.addEventListener(type,__qaNativeTapAck,true);return true})()");
      try {
        if(inputDialog){
          r=settleInputDialog(selector,q.getString("dialogValue"),expression);
          JSONObject n=r.getJSONObject("nativeGeometry");
          location[0]=n.getInt("left");location[1]=n.getInt("top");scale=n.getInt("width")/r.getDouble("w");
        }
        for(int i=0;i<count;i++){
        long started=SystemClock.uptimeMillis();
        if(i>0){
          r=new JSONObject((String)evaluate(expression));
          if(r.optDouble("h")<=0||!r.optBoolean("hit")||!r.optBoolean("visible"))throw new IllegalStateException("Tap series target unavailable: "+q.getString("selector"));
          scale=web.getWidth()/r.getDouble("w");
        }
        long injectionStarted=SystemClock.uptimeMillis();
        pointer(location[0]+(int)Math.round(r.getDouble("x")*scale),location[1]+(int)Math.round(r.getDouble("y")*scale));
        long injectionMs=SystemClock.uptimeMillis()-injectionStarted;
        if(acknowledge){
          long clickDeadline=SystemClock.uptimeMillis()+5000;
          int observed;
          while((observed=((Number)evaluate("window.__qaNativeTapCount")).intValue())!=i+1){
            if(SystemClock.uptimeMillis()>=clickDeadline)throw new TimeoutException("Native tap "+(i+1)+" on "+q.getString("selector")+" did not produce exactly one trusted click (expected="+(i+1)+", observed="+observed+", target="+r+", injection_ms="+injectionMs+", events="+nativeTapTrace()+")");
            SystemClock.sleep(20);
          }
        }
        if(i+1<count)SystemClock.sleep(Math.max(0,interval-(SystemClock.uptimeMillis()-started)));
      }} finally { if(acknowledge)evaluate("(()=>{for(const type of ['pointerdown','pointerup','pointercancel','click','contextmenu'])window.removeEventListener(type,__qaNativeTapAck,true);delete window.__qaNativeTapAck;delete window.__qaNativeTapCount;delete window.__qaNativeTapTrace;return true})()"); }
      if(inputDialog)return new JSONObject().put("trustedClicks",1).put("imeDismissed",r.getBoolean("imeDismissed"));
      return true;
    }
    if(action.equals("nodes")){JSONArray list=new JSONArray();nodes(getUiAutomation().getRootInActiveWindow(),list,0);return list;}
    if(action.equals("rotate")){int orientation=q.getBoolean("landscape")?ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE:ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;runOnMainSync(()->activity.setRequestedOrientation(orientation));return true;}
    if(action.equals("home"))return getUiAutomation().performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME);
    if(action.equals("resume")){runOnMainSync(()->activity.startActivity(intent().addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)));return true;}
    if(action.equals("relaunch")){runOnMainSync(()->activity.finish());launch();return true;}
    if(action.equals("finish")){done=true;return true;}
    throw new IllegalArgumentException("Unknown QA action");
  }
  @Override public void onStart() {
    Bundle result=new Bundle();
    try (ServerSocket server=new ServerSocket()) {
      server.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"),8765));
      launch();
      while(!done)try(Socket socket=server.accept()) {
        socket.setSoTimeout(40000);
        BufferedReader reader=new BufferedReader(new InputStreamReader(socket.getInputStream(),"UTF-8"));
        String line=reader.readLine();JSONObject response=new JSONObject();
        try {response.put("value",command(new JSONObject(line)));}catch(Exception e){response.put("error",e.toString());}
        Writer writer=new OutputStreamWriter(socket.getOutputStream(),"UTF-8");writer.write(response.toString()+"\n");writer.flush();
      } catch(SocketException|SocketTimeoutException e) {
        // The client records its failed/timed-out request. Keep the separate
        // probe alive so it can collect diagnostics and run the remaining checks.
        System.err.println("QA client disconnected: "+e);
      }
      result.putString("stream","Native QA probe finished\n");finish(Activity.RESULT_OK,result);
    } catch(Exception e){result.putString("stream",e.toString()+"\n");finish(Activity.RESULT_CANCELED,result);}
  }
}
