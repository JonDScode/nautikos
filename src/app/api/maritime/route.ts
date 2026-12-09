import { NextResponse } from 'next/server';
import { getMaritimeSnapshot } from '@/lib/maritime';

/**
 * NAUTIKOS — Maritime picture: ports (with live AIS congestion), chokepoints
 * (IMF PortWatch transits + geopolitical baseline) and live AIS vessels.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  const snap = await getMaritimeSnapshot();
  return NextResponse.json({
    ...snap,
    total_ports: snap.ports.length,
    total_chokepoints: snap.chokepoints.length,
    total_ships: snap.ships.length,
    timestamp: new Date().toISOString(),
    attribution: 'Chokepoint transits: IMF PortWatch (portwatch.imf.org), CC BY 4.0. Live AIS: aisstream.io.',
  }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
