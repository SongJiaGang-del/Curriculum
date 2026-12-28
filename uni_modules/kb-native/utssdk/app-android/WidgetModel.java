package uts.sdk.modules.kbNative;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;

/** 小组件要显示的内容。只依赖 Java 标准库，可以脱离手机测试。 */
public final class WidgetModel {
	private static final String[] WEEK = { "周日", "周一", "周二", "周三", "周四", "周五", "周六" };

	public static final class Row {
		public final long start, end;
		public final String name, room, building;
		Row(long start, long end, String name, String room, String building) { this.start = start; this.end = end; this.name = name; this.room = room; this.building = building; }
		public String time() { return clock(start) + "–" + clock(end); }
	}

	/** 没有课可显示时的说明。 */
	public String message = "打开课表看看";
	private final List<Row> rows = new ArrayList<>();

	public static WidgetModel parse(String text) {
		WidgetModel model = new WidgetModel();
		if (text == null || text.isEmpty()) return model;
		String[] lines = text.split("\n");
		model.message = lines[0];
		for (int i = 1; i < lines.length; i++) {
			String[] cells = lines[i].split("\t", -1);
			if (cells.length < 5) continue;
			try { model.rows.add(new Row(Long.parseLong(cells[0]), Long.parseLong(cells[1]), cells[2], cells[3], cells[4])); } catch (NumberFormatException ignored) { }
		}
		return model;
	}

	/** 正在上的或接下来的那节课。 */
	public Row next(long now) {
		for (Row row : rows) if (row.end > now) return row;
		return null;
	}

	/** next 之后、同一天的课。 */
	public List<Row> rest(long now, int limit) {
		List<Row> result = new ArrayList<>();
		Row next = next(now);
		if (next == null) return result;
		for (Row row : rows) if (row != next && row.start >= next.start && days(next.start, row.start) == 0 && result.size() < limit) result.add(row);
		return result;
	}

	public String status(long now) {
		Row row = next(now);
		if (row == null) return "";
		if (row.start <= now) return "上课中，" + clock(row.end) + " 下课";
		return day(now, row.start) + " " + clock(row.start) + " 上课";
	}

	/** 右侧列表的标题。 */
	public String restTitle(long now) {
		Row row = next(now);
		return row == null ? "" : days(now, row.start) == 0 ? "接下来" : day(now, row.start) + "还有";
	}

	/** 显示内容下一次变化的时间：上课、下课或跨天。 */
	public long nextChange(long now) {
		Calendar midnight = Calendar.getInstance();
		midnight.setTimeInMillis(now);
		midnight.add(Calendar.DAY_OF_MONTH, 1);
		midnight.set(Calendar.HOUR_OF_DAY, 0); midnight.set(Calendar.MINUTE, 0); midnight.set(Calendar.SECOND, 5); midnight.set(Calendar.MILLISECOND, 0);
		long result = midnight.getTimeInMillis();
		for (Row row : rows) {
			if (row.start > now) result = Math.min(result, row.start);
			if (row.end > now) result = Math.min(result, row.end);
		}
		return result;
	}

	static String day(long now, long time) {
		long days = days(now, time);
		if (days == 0) return "今天";
		if (days == 1) return "明天";
		Calendar date = Calendar.getInstance();
		date.setTimeInMillis(time);
		return days < 7 ? WEEK[date.get(Calendar.DAY_OF_WEEK) - 1] : (date.get(Calendar.MONTH) + 1) + "月" + date.get(Calendar.DAY_OF_MONTH) + "日";
	}

	private static long days(long from, long to) { return dayNumber(to) - dayNumber(from); }
	private static long dayNumber(long time) {
		Calendar date = Calendar.getInstance();
		date.setTimeInMillis(time);
		return Math.floorDiv(time + date.get(Calendar.ZONE_OFFSET) + date.get(Calendar.DST_OFFSET), 86400000L);
	}
	static String clock(long time) {
		Calendar date = Calendar.getInstance();
		date.setTimeInMillis(time);
		return String.format(Locale.ROOT, "%02d:%02d", date.get(Calendar.HOUR_OF_DAY), date.get(Calendar.MINUTE));
	}
}
