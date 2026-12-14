package acme.audit;

public class AuditLog {
    public static final int RETENTION_DAYS = 90;

    public String format(String actor, String action) {
        return actor + ":" + action;
    }

    /** Masks everything except the last four characters. */
    public String redact(String value) {
        if (value.length() <= 4) return "****";
        return "*".repeat(value.length() - 4) + value.substring(value.length() - 4);
    }
}
