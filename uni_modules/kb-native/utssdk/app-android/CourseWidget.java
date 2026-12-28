package uts.sdk.modules.kbNative;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import java.util.List;

/** 小号“下一节课”；大号见 TodayWidget。 */
public class CourseWidget extends AppWidgetProvider {
	private static final String STORE = "kb_widget", KEY = "text", REFRESH = "uts.sdk.modules.kbNative.REFRESH";

	public static void save(Context context, String text) {
		SharedPreferences store = context.getSharedPreferences(STORE, Context.MODE_PRIVATE);
		if (!text.equals(store.getString(KEY, null))) store.edit().putString(KEY, text).commit();
		refresh(context);
	}

	public static boolean pin(Context context, String kind) {
		if (Build.VERSION.SDK_INT < 26) return false;
		AppWidgetManager manager = context.getSystemService(AppWidgetManager.class);
		return manager != null && manager.isRequestPinAppWidgetSupported()
			&& manager.requestPinAppWidget(new ComponentName(context, "today".equals(kind) ? TodayWidget.class : CourseWidget.class), null, null);
	}

	@Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) { refresh(context); }

	@Override public void onReceive(Context context, Intent intent) {
		String action = intent.getAction();
		if (AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(action) || REFRESH.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)
			|| Intent.ACTION_TIMEZONE_CHANGED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) refresh(context);
		else super.onReceive(context, intent);
	}

	static void refresh(Context context) {
		AppWidgetManager manager = AppWidgetManager.getInstance(context);
		if (manager == null) return;
		ComponentName small = new ComponentName(context, CourseWidget.class), large = new ComponentName(context, TodayWidget.class);
		boolean hasSmall = manager.getAppWidgetIds(small).length > 0, hasLarge = manager.getAppWidgetIds(large).length > 0;
		if (!hasSmall && !hasLarge) return;
		long now = System.currentTimeMillis();
		WidgetModel model = WidgetModel.parse(context.getSharedPreferences(STORE, Context.MODE_PRIVATE).getString(KEY, null));
		if (hasSmall) manager.updateAppWidget(small, plate(context, model, now, "kb_widget_next"));
		if (hasLarge) {
			RemoteViews views = plate(context, model, now, "kb_widget_today");
			List<WidgetModel.Row> rest = model.rest(now, 3);
			views.setTextViewText(id(context, "kb_rest_title"), model.restTitle(now));
			for (int i = 0; i < 3; i++) {
				boolean show = i < rest.size();
				views.setViewVisibility(id(context, "kb_row" + i), show ? View.VISIBLE : View.GONE);
				if (!show) continue;
				views.setTextViewText(id(context, "kb_row" + i + "_name"), rest.get(i).name);
				views.setTextViewText(id(context, "kb_row" + i + "_info"), rest.get(i).time() + "  " + rest.get(i).room);
			}
			boolean empty = rest.isEmpty();
			views.setViewVisibility(id(context, "kb_rest_none"), empty ? View.VISIBLE : View.GONE);
			views.setTextViewText(id(context, "kb_rest_none"), model.next(now) == null ? "点一下打开课表" : "这之后没有课了");
			manager.updateAppWidget(large, views);
		}
		schedule(context, model.nextChange(now));
	}

	private static RemoteViews plate(Context context, WidgetModel model, long now, String layout) {
		RemoteViews views = new RemoteViews(context.getPackageName(), resource(context, layout, "layout"));
		WidgetModel.Row row = model.next(now);
		views.setTextViewText(id(context, "kb_status"), row == null ? "课表" : model.status(now));
		views.setTextViewText(id(context, "kb_building"), row == null ? "" : row.building);
		views.setViewVisibility(id(context, "kb_building"), row == null || row.building.isEmpty() ? View.GONE : View.VISIBLE);
		// 门牌号用大字；没有编号的场地名和说明文字用小一号。
		String main = row == null ? model.message : row.room;
		boolean big = row != null && main.length() <= 5;
		views.setViewVisibility(id(context, "kb_room"), big ? View.VISIBLE : View.GONE);
		views.setViewVisibility(id(context, "kb_room_long"), big ? View.GONE : View.VISIBLE);
		views.setTextViewText(id(context, big ? "kb_room" : "kb_room_long"), main);
		views.setTextViewText(id(context, "kb_name"), row == null ? "" : row.name);
		Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
		if (launch != null) views.setOnClickPendingIntent(id(context, "kb_root"), PendingIntent.getActivity(context, 0, launch, flags()));
		return views;
	}

	/** 到下一次上课、下课或零点时刷新。允许系统略微推迟，不唤醒屏幕，不耗电。 */
	private static void schedule(Context context, long time) {
		AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
		if (alarms == null) return;
		Intent intent = new Intent(context, CourseWidget.class).setAction(REFRESH);
		alarms.set(AlarmManager.RTC, time + 1000, PendingIntent.getBroadcast(context, 1, intent, flags()));
	}

	private static int flags() { return PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0); }
	private static int id(Context context, String name) { return resource(context, name, "id"); }
	private static int resource(Context context, String name, String type) {
		int found = context.getResources().getIdentifier(name, type, context.getPackageName());
		if (found != 0) return found;
		// 资源包名与应用包名不一致时，以应用图标所在的包为准。
		return context.getResources().getIdentifier(name, type, context.getResources().getResourcePackageName(context.getApplicationInfo().icon));
	}
}
