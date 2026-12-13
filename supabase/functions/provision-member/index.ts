// provision-member — кабинет агентства заводит сотрудника: учётная запись и профиль с правами по разделам
// (окно «Новый сотрудник»). Ходит в базу служебным ключом — правила базы её не останавливают, права
// проверяет сама (rights.mjs): заводить сотрудников может владелец, суперадмин или сотрудник с правом
// «править команду» — тот же, кто в базе меняет права сотрудников (profiles_team_update); уволенный — никто.
// До 2026-12-13 функция пускала любого сотрудника агентства: без права на команду можно было завести себе
// второй вход с любыми правами (финансы, все разделы).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { canEdit } from './rights.mjs';
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const jwt = req.headers.get('Authorization')?.replace('Bearer ', '');
    if (!jwt) return json({ error: 'no token' }, 401);

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false } },
    );

    const { data: { user: caller } } = await admin.auth.getUser(jwt);
    if (!caller) return json({ error: 'invalid token' }, 401);
    const { data: cp } = await admin.from('profiles')
      .select('id, role, agency_id, permissions, is_director, archived_at').eq('id', caller.id).single();
    if (!canEdit(cp, 'team'))
      return json({ error: 'Нет права заводить сотрудников: нужно право «править» в разделе «Команда»' }, 403);
    // без агентства не заводим: суперадмин без своего агентства завёл бы сотрудника «ничьим»
    if (!cp.agency_id) return json({ error: 'Не указано агентство: заводите сотрудника из кабинета агентства' }, 400);

    const { email, password, login, full_name, role_title, dept, color, permissions } =
      await req.json();
    if (!email || !password || !full_name)
      return json({ error: 'email, password, full_name required' }, 400);

    const { data: created, error: uErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { full_name, role: 'member' },
    });
    if (uErr || !created?.user) return json({ error: uErr?.message ?? 'createUser failed' }, 400);
    const uid = created.user.id;

    const { data: prof, error: pErr } = await admin.from('profiles').insert({
      id: uid, role: 'member', agency_id: cp.agency_id,
      full_name, login: login ?? null, role_title: role_title ?? 'Сотрудник',
      dept: dept ?? 'Продакшн', color: color ?? '#37E6C8',
      permissions: (permissions && typeof permissions === 'object' && !Array.isArray(permissions)) ? permissions : {},
    }).select().single();
    if (pErr) {
      const { error: dErr } = await admin.auth.admin.deleteUser(uid);
      if (dErr) { console.error('provision-member: откат входа не удался', uid, dErr.message); return json({ error: 'Профиль не создан, а вход удалить не удалось — сообщите администратору: ' + uid }, 500); }
      return json({ error: pErr.message }, 400);
    }

    return json({ member: prof, login_email: email }, 201);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
