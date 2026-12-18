import { Card, Header } from '../components';

export function TradesScreen() {
  return (
    <>
      <Header title="Trades" back={false} />
      <div className="content">
        <Card title="Coming in Phase 2">
          <p>Trades arrive in the next phase: a trade block, Get Offers, counter offers, a value meter and a trade deadline after Week 8.</p>
          <p className="muted small">See docs/ROADMAP.md for the plan.</p>
        </Card>
      </div>
    </>
  );
}
