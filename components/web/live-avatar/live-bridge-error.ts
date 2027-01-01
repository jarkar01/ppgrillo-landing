import type { LiveLanguage } from '@/components/web/live-avatar/types'

/**
 * Why the Cloud Run bridge could not be used:
 * - `http`: the bridge answered the handshake with a non-101 HTTP status (`status`; `iam` when Cloud Run's invoker check blocked it).
 * - `timeout`: no answer within `LIVE_BRIDGE_CONNECT_TIMEOUT_MS`.
 * - `closed`: the socket closed before opening and the server-side probe could not explain why (`closeCode`).
 * - `unreachable`: DNS/TLS/network failure reaching the bridge.
 */
export type LiveBridgeFailure =
  | { kind: 'http'; status: number; iam: boolean }
  | { kind: 'timeout' }
  | { kind: 'closed'; closeCode?: number }
  | { kind: 'dropped'; closeCode?: number; reason?: string }
  | { kind: 'unreachable' }

export class LiveBridgeError extends Error {
  constructor(readonly failure: LiveBridgeFailure) {
    super(`Live bridge unavailable: ${JSON.stringify(failure)}`)
    this.name = 'LiveBridgeError'
  }
}

export function describeLiveBridgeFailure(failure: LiveBridgeFailure, language: LiveLanguage): string {
  const es = language === 'es'
  switch (failure.kind) {
    case 'http':
      if (failure.iam)
        return es
          ? `Cloud Run rechazó la conexión: ${failure.status} (acceso IAM)`
          : `Cloud Run refused the connection: ${failure.status} (IAM access)`
      if (failure.status === 401 || failure.status === 403)
        return es
          ? `Cloud Run rechazó la conexión (${failure.status})`
          : `Cloud Run refused the connection (${failure.status})`
      return es
        ? `Cloud Run respondió ${failure.status} en lugar de abrir el WebSocket`
        : `Cloud Run answered ${failure.status} instead of opening the WebSocket`
    case 'timeout':
      return es ? 'Cloud Run no respondió a tiempo' : 'Cloud Run did not answer in time'
    case 'closed':
      return es
        ? `Cloud Run cerró la conexión antes de abrir${failure.closeCode ? ` (código ${failure.closeCode})` : ''}`
        : `Cloud Run closed the connection before opening${failure.closeCode ? ` (code ${failure.closeCode})` : ''}`
    case 'dropped': {
      const code = failure.closeCode ? (es ? ` (código ${failure.closeCode})` : ` (code ${failure.closeCode})`) : ''
      const reason = failure.reason ? `: ${failure.reason}` : ''
      return es ? `Cloud Run cerró la sesión${code}${reason}` : `Cloud Run closed the session${code}${reason}`
    }
    case 'unreachable':
      return es ? 'No se pudo alcanzar Cloud Run' : 'Could not reach Cloud Run'
  }
}
