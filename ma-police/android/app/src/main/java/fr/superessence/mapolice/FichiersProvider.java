package fr.superessence.mapolice;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;

/**
 * Donne accès, le temps d'une action, aux fichiers du cache de l'appli :
 * photos/ (écrites par l'appareil photo) et partage/ (police .ttf, image du texte).
 * Rien d'autre n'est exposé.
 */
public class FichiersProvider extends ContentProvider {

    static Uri uriPour(Context c, String chemin) {
        return Uri.parse("content://" + c.getPackageName() + ".fichiers/" + chemin);
    }

    static File fichier(Context c, Uri u) {
        String p = u.getPath();
        if (p == null) return null;
        try {
            File base = c.getCacheDir().getCanonicalFile();
            File f = new File(base, p).getCanonicalFile();
            String rel = f.getPath().substring(Math.min(f.getPath().length(), base.getPath().length()));
            if (!f.getPath().startsWith(base.getPath() + File.separator)) return null;
            if (!(rel.startsWith("/photos/") || rel.startsWith("/partage/"))) return null;
            return f;
        } catch (IOException e) {
            return null;
        }
    }

    @Override
    public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = fichier(getContext(), uri);
        if (f == null) throw new FileNotFoundException(String.valueOf(uri));
        //noinspection ResultOfMethodCallIgnored
        f.getParentFile().mkdirs();
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.parseMode(mode));
    }

    @Override
    public String getType(Uri uri) { return MainActivity.typeMime(String.valueOf(uri.getPath())); }

    @Override
    public Cursor query(Uri uri, String[] projection, String sel, String[] args, String tri) {
        File f = fichier(getContext(), uri);
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        if (f != null) c.addRow(new Object[]{f.getName(), f.length()});
        return c;
    }

    @Override
    public Uri insert(Uri uri, ContentValues v) { return null; }

    @Override
    public int delete(Uri uri, String s, String[] a) { return 0; }

    @Override
    public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
