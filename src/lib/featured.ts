// The featured ("main event") game is the newest Steam game the admins
// approved. It changes on its own when a new Steam game is approved.
// Games approved at the same moment (for example a migration that adds
// several) are ordered by release date, newest first.

type OrderableQuery = {
  order(column: string, options: { ascending: boolean; nullsFirst?: boolean }): OrderableQuery;
};

export function orderByNewestApproved<Q>(query: Q): Q {
  return (query as unknown as OrderableQuery)
    .order("reviewed_at", { ascending: false, nullsFirst: false })
    .order("release_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false }) as unknown as Q;
}

// An admin spotlight only wins while it is newer than the latest approval.
export function pickFeatured<G extends { reviewed_at: string | null; spotlight_at: string | null }>(
  newest: G | null,
  spotlight: G | null,
): G | null {
  if (!spotlight?.spotlight_at) return newest;
  if (!newest?.reviewed_at) return spotlight;
  return Date.parse(spotlight.spotlight_at) > Date.parse(newest.reviewed_at) ? spotlight : newest;
}
