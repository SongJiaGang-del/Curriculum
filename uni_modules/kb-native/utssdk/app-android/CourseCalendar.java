package uts.sdk.modules.kbNative;

import android.content.ContentProviderOperation;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Reminders;
import java.util.ArrayList;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 课表提醒单独放在一个本机日历里，与用户自己的日程完全隔开。
 * 取消提醒就是删除这个日历，系统会连同其中的日程和提醒一起清掉。
 */
public final class CourseCalendar {
	private static final String ACCOUNT = "curriculum.local";
	private static final String NAME = "课表提醒";
	private static final String OURS = Calendars.ACCOUNT_NAME + "=? AND " + Calendars.ACCOUNT_TYPE + "=?";
	private static final String[] OURS_ARGS = { ACCOUNT, CalendarContract.ACCOUNT_TYPE_LOCAL };
	private static final int BATCH = 100;

	private CourseCalendar() {}

	/** 以“同步适配器”身份操作，删除才是真正删除，而不是只打删除标记。 */
	private static Uri own(Uri uri) {
		return uri.buildUpon()
			.appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
			.appendQueryParameter(Calendars.ACCOUNT_NAME, ACCOUNT)
			.appendQueryParameter(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
			.build();
	}

	private static ArrayList<Long> calendars(ContentResolver resolver) {
		ArrayList<Long> ids = new ArrayList<>();
		Cursor cursor = resolver.query(Calendars.CONTENT_URI, new String[] { Calendars._ID }, OURS, OURS_ARGS, null);
		if (cursor == null) return ids;
		try { while (cursor.moveToNext()) ids.add(cursor.getLong(0)); } finally { cursor.close(); }
		return ids;
	}

	private static long create(ContentResolver resolver) {
		ContentValues values = new ContentValues();
		values.put(Calendars.ACCOUNT_NAME, ACCOUNT);
		values.put(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL);
		values.put(Calendars.OWNER_ACCOUNT, ACCOUNT);
		values.put(Calendars.NAME, NAME);
		values.put(Calendars.CALENDAR_DISPLAY_NAME, NAME);
		values.put(Calendars.CALENDAR_COLOR, 0xFF0F5B45);
		values.put(Calendars.CALENDAR_ACCESS_LEVEL, Calendars.CAL_ACCESS_OWNER);
		values.put(Calendars.CALENDAR_TIME_ZONE, TimeZone.getDefault().getID());
		values.put(Calendars.VISIBLE, 1);
		values.put(Calendars.SYNC_EVENTS, 1);
		Uri uri = resolver.insert(own(Calendars.CONTENT_URI), values);
		return uri == null ? -1 : ContentUris.parseId(uri);
	}

	private static long newestEvent(ContentResolver resolver, long calendar) {
		Cursor cursor = resolver.query(Events.CONTENT_URI, new String[] { Events._ID }, Events.CALENDAR_ID + "=?", new String[] { String.valueOf(calendar) }, Events._ID + " DESC");
		if (cursor == null) return 0;
		try { return cursor.moveToFirst() ? cursor.getLong(0) : 0; } finally { cursor.close(); }
	}

	public static String sync(Context context, String rows, int lead) {
		ContentResolver resolver = context.getContentResolver();
		long calendar = -1, previous = 0;
		try {
			JSONArray items = new JSONArray(rows);
			ArrayList<Long> existing = calendars(resolver);
			calendar = existing.isEmpty() ? create(resolver) : existing.get(0);
			if (calendar < 0) return "error:系统日历不允许新建日历，请确认手机自带日历可用";
			previous = newestEvent(resolver, calendar);
			String zone = TimeZone.getDefault().getID();
			ArrayList<ContentProviderOperation> batch = new ArrayList<>();
			for (int i = 0; i < items.length(); i++) {
				JSONObject item = items.getJSONObject(i);
				int event = batch.size();
				batch.add(ContentProviderOperation.newInsert(own(Events.CONTENT_URI))
					.withValue(Events.CALENDAR_ID, calendar)
					.withValue(Events.TITLE, item.getString("title"))
					.withValue(Events.EVENT_LOCATION, item.optString("room"))
					.withValue(Events.DESCRIPTION, item.optString("note"))
					.withValue(Events.DTSTART, item.getLong("start"))
					.withValue(Events.DTEND, item.getLong("end"))
					.withValue(Events.EVENT_TIMEZONE, zone)
					.withValue(Events.HAS_ALARM, 1)
					.build());
				batch.add(ContentProviderOperation.newInsert(own(Reminders.CONTENT_URI))
					.withValueBackReference(Reminders.EVENT_ID, event)
					.withValue(Reminders.MINUTES, lead)
					.withValue(Reminders.METHOD, Reminders.METHOD_ALERT)
					.build());
				if (batch.size() >= BATCH) { resolver.applyBatch(CalendarContract.AUTHORITY, batch); batch = new ArrayList<>(); }
			}
			if (!batch.isEmpty()) resolver.applyBatch(CalendarContract.AUTHORITY, batch);
			// 新日程全部写好以后才删旧的，中途失败不会两头落空。
			resolver.delete(own(Events.CONTENT_URI), Events.CALENDAR_ID + "=? AND " + Events._ID + "<=?", new String[] { String.valueOf(calendar), String.valueOf(previous) });
			return "ok:" + items.length();
		} catch (SecurityException error) {
			return "error:没有日历权限，请到系统设置里允许「课表」使用日历";
		} catch (Exception error) {
			if (calendar >= 0) {
				try { resolver.delete(own(Events.CONTENT_URI), Events.CALENDAR_ID + "=? AND " + Events._ID + ">?", new String[] { String.valueOf(calendar), String.valueOf(previous) }); } catch (Exception ignored) { }
			}
			return "error:没能写入系统日历，原来的提醒没有改动";
		}
	}

	public static int clear(Context context) {
		ContentResolver resolver = context.getContentResolver();
		ArrayList<Long> ids = calendars(resolver);
		for (long id : ids) {
			resolver.delete(own(Events.CONTENT_URI), Events.CALENDAR_ID + "=?", new String[] { String.valueOf(id) });
			resolver.delete(own(ContentUris.withAppendedId(Calendars.CONTENT_URI, id)), null, null);
		}
		int left = calendars(resolver).size();
		for (long id : ids) {
			Cursor cursor = resolver.query(Events.CONTENT_URI, new String[] { Events._ID }, Events.CALENDAR_ID + "=?", new String[] { String.valueOf(id) }, null);
			if (cursor == null) continue;
			try { left += cursor.getCount(); } finally { cursor.close(); }
		}
		return left;
	}
}
