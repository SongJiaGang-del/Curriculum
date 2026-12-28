package uts.sdk.modules.kbNative;

import android.content.Context;
import android.net.Uri;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** 读写用户在系统文件选择器里选中的那一个文件，不需要存储权限。 */
public final class Documents {
	private static final int LIMIT = 10 * 1024 * 1024;
	private Documents() {}

	public static String read(Context context, String uri) {
		try (InputStream input = context.getContentResolver().openInputStream(Uri.parse(uri))) {
			if (input == null) return "";
			ByteArrayOutputStream output = new ByteArrayOutputStream();
			byte[] buffer = new byte[16384];
			int size;
			while ((size = input.read(buffer)) > 0) {
				output.write(buffer, 0, size);
				if (output.size() > LIMIT) return "";
			}
			return Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
		} catch (Exception error) { return ""; }
	}

	public static boolean write(Context context, String uri, String text) {
		try (OutputStream output = context.getContentResolver().openOutputStream(Uri.parse(uri), "wt")) {
			if (output == null) return false;
			output.write(text.getBytes(StandardCharsets.UTF_8));
			output.flush();
			return true;
		} catch (Exception error) { return false; }
	}
}
