import type { SeverityLevel } from '../types';

export interface SampleLogPreset {
  id: string;
  label: string;
  title: string;
  service: string;
  environment: string;
  severity: SeverityLevel;
  description: string;
  raw_log: string;
}

export const SAMPLE_LOG_PRESETS: SampleLogPreset[] = [
  {
    id: 'pg-checkout',
    label: '1. PostgreSQL Pool Exhaustion (checkout-service)',
    title: 'PostgreSQL connection pool timeout during checkout peak',
    service: 'checkout-service',
    environment: 'production',
    severity: 'Critical',
    description: 'Customers experiencing HTTP 500 errors during checkout due to PostgreSQL pool exhaustion.',
    raw_log: `2026-12-16T14:12:03.112Z ERROR [checkout-service] sqlalchemy.pool.impl.QueuePool - Connection acquisition timeout after 30.0s (pool_size=10, max_overflow=5, checked_out=15)
2026-12-16T14:12:03.115Z ERROR [checkout-service] psycopg2.OperationalError: FATAL: remaining connection slots are reserved for non-replication superuser connections
  File "/app/db/session.py", line 48, in get_connection
  File "/app/services/order_repo.py", line 112, in create_order
2026-12-16T14:12:04.402Z WARN  [checkout-service] DATABASE_URL=postgresql://app_user:Sup3rS3cr3tPass@pg-prod-01.internal:5432/orders_db
2026-12-16T14:12:05.890Z ERROR [checkout-service] sqlalchemy.exc.TimeoutError: QueuePool limit of size 10 overflow 5 reached, connection timed out, timeout 30.00
2026-12-16T14:12:06.101Z ERROR [checkout-service] HTTP 500 Internal Server Error on POST /api/v1/checkout`,
  },
  {
    id: 'pg-billing',
    label: '2. Similar DB Timeout in billing-service (Demo Step 2)',
    title: 'Database connection acquisition timeout in billing-service',
    service: 'billing-service',
    environment: 'production',
    severity: 'High',
    description: 'Recurring invoice workers failing with QueuePool timeout against primary PostgreSQL cluster.',
    raw_log: `2026-12-16T16:04:11.008Z ERROR [billing-service] sqlalchemy.exc.TimeoutError: QueuePool limit of size 10 overflow 0 reached, connection timed out, timeout 30.00
2026-12-16T16:04:11.419Z ERROR [billing-service] psycopg2.OperationalError: connection to server at "pg-prod-02.internal" port 5432 failed: timeout expired
  File "/srv/billing/workers/invoice_runner.py", line 87, in process_batch
2026-12-16T16:04:12.012Z ERROR [billing-service] sqlalchemy.exc.TimeoutError: QueuePool limit of size 10 overflow 0 reached, connection timed out, timeout 30.00
2026-12-16T16:04:12.905Z CRITICAL [billing-service] Invoice reconciliation batch aborted (exit_code=1)`,
  },
  {
    id: 'redis-auth',
    label: '3. Redis Connection Refused (session-gateway)',
    title: 'Redis ECONNREFUSED causing session validation failures',
    service: 'session-gateway',
    environment: 'production',
    severity: 'High',
    description: 'Session lookups failing across edge API nodes after Redis sentinel failover.',
    raw_log: `2026-12-16T11:32:18.440Z ERROR [session-gateway] ioredis: ConnectionRefusedError: connect ECONNREFUSED 10.24.8.15:6379
2026-12-16T11:32:18.442Z ERROR [session-gateway] Error connecting to Redis at redis://default:r3d1sSecret99@redis-cache.internal:6379/0
2026-12-16T11:32:19.120Z ERROR [session-gateway] ioredis: ConnectionRefusedError: connect ECONNREFUSED 10.24.8.15:6379
2026-12-16T11:32:19.900Z ERROR [session-gateway] HTTP 502 Bad Gateway returned to client on GET /api/v1/session`,
  },
  {
    id: 'java-oom',
    label: '4. Java Heap OutOfMemoryError (analytics-worker)',
    title: 'Java heap space OutOfMemoryError in report export worker',
    service: 'analytics-worker',
    environment: 'staging',
    severity: 'Critical',
    description: 'JVM worker crashed with Exit Code 137 while aggregating large CSV export payloads.',
    raw_log: `2026-12-16T09:44:50.212Z SEVERE [analytics-worker] java.lang.OutOfMemoryError: Java heap space
	at java.base/java.util.Arrays.copyOf(Arrays.java:3512)
	at com.opsrecall.export.CsvReportBuilder.serializeRows(CsvReportBuilder.java:144)
	at com.opsrecall.export.ExportController.runJob(ExportController.java:63)
2026-12-16T09:44:51.004Z ERROR [analytics-worker] Container analytics-worker-7c9d exited with code 137 (OOMKilled)
2026-12-16T09:44:51.510Z WARN  [analytics-worker] Kubernetes pod status: CrashLoopBackOff`,
  },
];
