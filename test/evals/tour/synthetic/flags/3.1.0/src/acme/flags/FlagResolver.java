package acme.flags;

import java.io.IOException;
import java.io.InputStream;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.ConcurrentHashMap;

public class FlagResolver {
    /** Cached flag values expire after this many seconds. */
    public static final int DEFAULT_TTL_SECONDS = 45;

    private record Entry(String value, long loadedAtMillis) {
    }

    private final Map<String, Entry> cache = new ConcurrentHashMap<>();

    /**
     * Lookup order: the system property {@code acme.flag.<key>} wins, then the environment variable
     * {@code ACME_FLAG_<KEY>} (dashes become underscores), then {@code flags.properties} on the classpath.
     * A blank value counts as unset and the lookup continues with the next source.
     * Results (including misses) are cached for {@link #DEFAULT_TTL_SECONDS} seconds.
     */
    public String resolve(String key) {
        long now = System.currentTimeMillis();
        Entry cached = cache.get(key);
        if (cached != null && now - cached.loadedAtMillis() < DEFAULT_TTL_SECONDS * 1000L) {
            return cached.value();
        }
        String value = lookup(key);
        cache.put(key, new Entry(value, now));
        return value;
    }

    private String lookup(String key) {
        String prop = System.getProperty("acme.flag." + key);
        if (prop != null && !prop.isBlank()) {
            return prop;
        }
        String env = System.getenv("ACME_FLAG_" + key.toUpperCase().replace('-', '_'));
        if (env != null && !env.isBlank()) {
            return env;
        }
        try (InputStream in = FlagResolver.class.getResourceAsStream("/flags.properties")) {
            if (in != null) {
                Properties props = new Properties();
                props.load(in);
                String value = props.getProperty(key);
                if (value != null && !value.isBlank()) {
                    return value;
                }
            }
        } catch (IOException ignored) {
            // an unreadable file counts as unset
        }
        return null;
    }
}
