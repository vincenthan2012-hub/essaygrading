let client;

export async function connectCloud() {
  const response = await fetch('/api/cloud-config');
  if (!response.ok) throw new Error('无法读取 Supabase 配置，请检查工作台服务。');
  const {url,key} = await response.json();
  if (!url || !key) throw new Error('Supabase 尚未配置。请在项目的 .env 中填写 Project URL 和 Publishable Key，再重启工作台。');
  client = window.supabase.createClient(url,key,{auth:{flowType:'pkce'}});
  return client;
}

export async function writeReview(entry,{legacyId,id} = {}) {
  const row = {data:entry,created_at:new Date(entry.created).toISOString()};
  if (id) row.id = id;
  if (legacyId) row.legacy_id = legacyId;
  const query = legacyId
    ? client.from('essay_reviews').upsert(row,{onConflict:'user_id,legacy_id',ignoreDuplicates:true})
    : id ? client.from('essay_reviews').upsert(row,{onConflict:'id',ignoreDuplicates:true})
      : client.from('essay_reviews').insert(row);
  const {error} = await query;
  if (error) throw error;
}

export async function listReviews() {
  const {data,error} = await client.from('essay_reviews').select('id,created_at,name:data->>name,kind:data->>kind,exam:data->>exam,task:data->>task')
    .order('created_at',{ascending:false}).limit(100);
  if (error) throw error;
  return data.map(({created_at,...row}) => ({...row,created:new Date(created_at).getTime()}));
}

export async function readReview(id) {
  const {data,error} = await client.from('essay_reviews').select('data').eq('id',id).single();
  if (error) throw error;
  return data.data;
}
