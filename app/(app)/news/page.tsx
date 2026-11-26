import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getNewsFeed, researchStatus } from "@/lib/market-news";
import { NewsView } from "@/components/news-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Newsroom — MockTrade Matrix",
  description: "A simulated daily briefing and research feed generated from the MockTrade Matrix market engine.",
  robots: { index: false, follow: false },
};

export default async function NewsPage() {
  const user = await requireUser();
  return (
    <NewsView
      feed={getNewsFeed()}
      research={researchStatus(user.id)}
      region={user.region}
    />
  );
}
