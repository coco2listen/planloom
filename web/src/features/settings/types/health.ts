export interface HealthVO {
  service: 'planloom';
  pid: number;
  status: 'UP' | 'DEGRADED';
  initialized: boolean;
}
