import { ProsePage } from "../../../components/SiteChrome";
import { HistoryView } from "../../../components/HistoryView";
import { isWatchableMint } from "../../../lib/history";
import { notFound } from "next/navigation";

export const metadata = { title: "Exit history", description: "Is the exit getting easier or harder? Daily exit-cost snapshots recorded by Egress, plus CoinGecko trading backfill." };

export default async function HistoryPage({ params }) {
  const { mint } = await params;
  if (!isWatchableMint(mint)) notFound();
  return <ProsePage title="" lede=""><HistoryView mint={mint} /></ProsePage>;
}
