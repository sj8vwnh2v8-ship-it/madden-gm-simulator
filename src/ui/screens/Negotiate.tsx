import { useLeague } from '../store';
import { Card, Header } from '../components';
import { NegotiationPanel } from '../Negotiation';
import { ovrClass } from '../format';

export function NegotiateScreen({ id }: { id: number }) {
  const league = useLeague();
  const p = league.players[id];
  if (!p) return null;
  return (
    <div className="screen">
      <Header title="Contract Talks" subtitle={`${p.pos} ${p.first} ${p.last}`} />
      <Card
        title={
          <span>
            <span className={ovrClass(p.ovr)}>{p.ovr}</span> {p.first} {p.last}
          </span>
        }
      >
        <NegotiationPanel id={id} />
      </Card>
    </div>
  );
}
