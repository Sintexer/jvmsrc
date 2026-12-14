package acme.audit;

public class AuditLog {
    public static final int RETENTION_DAYS = 30;

    public String format(String actor, String action) {
        return actor + ":" + action;
    }
}
