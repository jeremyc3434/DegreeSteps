/** Owner-only aggregate report. Keep addresses, plan details and tokens inside D1.
 * A request is transactional. Only an active, explicit plan-email choice counts
 * as consent, even if the same address appears on several other forms.
 */
const DAY=86400000;
const sources=[
  ['degree-plan','Degree plans'],
  ['workspace','My plan'],
  ['article','Guides and articles'],
  ['estimate','Calculator estimates']
];

// Read one consistent snapshot, including the generation marker. During a
// paginated sync the directory can contain both new and old account records.
const report=`
WITH bounds AS (
  SELECT ? AS as_of, ? AS start_at, ? AS owner_email, ? AS connected
), directory AS (
  SELECT generation, updated_at FROM business_student_sync, bounds
  WHERE id='supabase-auth' AND complete=1 AND connected=1
), members AS (
  SELECT lower(trim(d.email)) AS address, min(d.created_at) AS registered_at
  FROM business_student_directory d JOIN directory s ON d.generation=s.generation, bounds
  WHERE d.excluded=0 AND trim(d.email)<>'' AND lower(trim(d.email))<>owner_email
  GROUP BY lower(trim(d.email))
), plans AS (
  SELECT lower(trim(email)) AS address, created_at, unsubscribed_at,
    updates_opt_in=1 AND unsubscribed_at IS NULL AS opted_in,
    send_status='sent' AND send_error<>'delivery_unconfirmed' AS sent,
    CASE WHEN source_path='/plan.html' THEN 'workspace'
         WHEN source_path LIKE '/degree-plans/%' AND consent_version='plan-email-estimate-v1' THEN 'estimate'
         WHEN source_path LIKE '/degree-plans/%' THEN 'degree-plan'
         ELSE 'article' END AS source
  FROM plan_email_requests, bounds
  WHERE expires_at>as_of AND created_at<=as_of AND trim(email)<>''
    AND lower(trim(email))<>owner_email
), subscribers AS (
  SELECT DISTINCT address FROM plans WHERE opted_in=1
), other_forms AS (
  SELECT email FROM plan_review_requests, bounds WHERE created_at BETWEEN as_of-365*86400000 AND as_of
  UNION ALL SELECT email FROM school_inquiries, bounds WHERE created_at BETWEEN as_of-365*86400000 AND as_of
  UNION ALL SELECT email FROM plan_alert_subscriptions, bounds WHERE created_at<=as_of
  UNION ALL SELECT r.contact_email FROM college_interest_requests r
  JOIN college_organizations o ON o.id=r.organization_id, bounds
  WHERE o.status='verified' AND r.withdrawn_at IS NULL AND r.created_at<=as_of
    AND trim(r.consent_text)<>'' AND trim(r.consent_version)<>''
), contacts AS (
  SELECT address FROM plans
  UNION SELECT lower(trim(email)) FROM other_forms, bounds
  WHERE trim(email)<>'' AND lower(trim(email))<>owner_email
), recent AS (
  SELECT p.address, p.source, p.created_at, p.sent, CASE WHEN p.opted_in=1 THEN p.address END AS selected, s.address AS subscriber
  FROM plans p LEFT JOIN subscribers s USING(address), bounds WHERE p.created_at>=start_at
), first_requests AS (
  SELECT address, min(created_at) AS first_at FROM recent GROUP BY address
), accounts AS (
  SELECT count(*) FILTER (WHERE registered_at<=first_at) AS existing,
    count(*) FILTER (WHERE registered_at>first_at) AS joinedAfter,
    count(*) FILTER (WHERE m.address IS NULL) AS unmatched,
    count(*) FILTER (WHERE m.address IS NOT NULL AND registered_at IS NULL) AS unknownDate
  FROM first_requests f LEFT JOIN members m USING(address)
), audience AS (
  SELECT (SELECT updated_at FROM directory) AS syncedAt,
    (SELECT max(created_at) FROM recent) AS newest,
    (SELECT count(*) FROM contacts) AS formAddresses,
    (SELECT count(DISTINCT address) FROM plans) AS planAddresses,
    (SELECT count(*) FROM subscribers) AS active,
    (SELECT count(*) FROM members) AS registered,
    (SELECT count(*) FROM contacts JOIN members USING(address)) AS overlap,
    (SELECT count(DISTINCT address) FROM plans,bounds WHERE unsubscribed_at BETWEEN start_at AND as_of) AS unsubscribed
), metrics AS (
  SELECT 'all' AS id, count(*) AS requests, count(DISTINCT address) AS addresses,
    count(DISTINCT subscriber) AS subscribers, count(DISTINCT selected) AS activeFromRequests, coalesce(sum(sent),0) AS sent FROM recent
  UNION ALL
  SELECT source,count(*),count(DISTINCT address),count(DISTINCT subscriber),count(DISTINCT selected),sum(sent)
  FROM recent GROUP BY source
)
SELECT * FROM metrics, audience, accounts`;

export async function readOwnerEmail(ctx,connected){
  const params=ctx.url.searchParams;
  const range=params.get('days')??'30';
  if([...params.keys()].some(key=>key!=='days')||params.getAll('days').length>1||!['7','30','90','365'].includes(range)){
    ctx.fail(400,'Choose 7, 30, 90 or 365 days.');
  }
  const days=Number(range),startAt=Math.floor(ctx.now/DAY)*DAY-(days-1)*DAY;
  const ownerEmail=(ctx.user.email||'').trim().toLowerCase();
  const {results}=await ctx.db.prepare(report).bind(ctx.now,startAt,ownerEmail,connected?1:0).all();
  const total=results.find(row=>row.id==='all');
  function metrics(id){
    const {requests=0,addresses=0,subscribers=0,activeFromRequests=0,sent=0}=results.find(row=>row.id===id)||{};
    return {requests,unique:addresses,subscribers,activeFromRequests,sent,saved:requests-sent};
  }
  const {formAddresses,planAddresses,active,registered,overlap,syncedAt,existing,joinedAfter,unmatched,unknownDate}=total;
  const available=syncedAt!=null;
  return ctx.json({
    generatedAt:ctx.now,startAt,days,ownerExcluded:!!ownerEmail,
    period:{...metrics('all'),unsubscribed:total.unsubscribed},
    sources:sources.map(([id,label])=>({id,label,...metrics(id)})),
    audience:{formAddresses,planAddresses,subscribers:active,registered:available?registered:null,
      overlap:available?overlap:null,unique:available?formAddresses+registered-overlap:null},
    directory:{status:available?'available':connected?'needs-sync':'not-connected',syncedAt,
      newerRequests:available&&total.newest>syncedAt},
    accounts:available?{existing,joinedAfter,unmatched,unknownDate}:null
  });
}
