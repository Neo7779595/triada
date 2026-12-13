// provision-client — кабинет агентства заводит проект вместе с учётной записью клиента
// (projects.client_id) или привязывает клиента к уже существующему проекту (project.id).
// Ходит в базу служебным ключом — правила базы её не останавливают, права проверяет сама (rights.mjs):
//   завести проект — владелец, суперадмин или сотрудник с правом «править проекты»;
//   привязать клиента — только к проекту своего агентства, у которого клиента ещё нет и который виден
//     вызывающему (весь список проектов или он в команде проекта);
//   сотрудник «свои проекты», заведя проект, сразу входит в его команду — иначе проект пропадал у него из списка;
//   уволенный — ничего.
// До 2026-12-13 функция пускала любого сотрудника агентства и давала привязать нового клиента (с паролем,
// который задаёт вызывающий) к любому проекту агентства, отвязав прежнего.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { attachAllowed, canEdit, joinAsCreator } from './rights.mjs';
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
    if (!canEdit(cp, 'projects'))
      return json({ error: 'Нет права заводить проекты: нужно право «править» в разделе «Проекты»' }, 403);

    const { email, password, login, full_name, project } = await req.json();
    if (!email || !password || !project?.name)
      return json({ error: 'email, password, project.name required' }, 400);

    // привязка к существующему проекту — проверяем до того, как заводить учётную запись
    let target = null;
    if (project.id) {
      const { data: tp } = await admin.from('projects')
        .select('id, agency_id, client_id').eq('id', project.id).maybeSingle();
      let inTeam = false;
      if (tp) {
        const { data: pm } = await admin.from('project_members')
          .select('project_id').eq('project_id', tp.id).eq('member_id', cp.id).limit(1);
        inTeam = !!(pm && pm.length);
      }
      if (!attachAllowed(cp, tp, inTeam))
        return json({ error: 'К этому проекту клиента не привязать: проект не ваш, не виден вам или у него уже есть клиент' }, 403);
      target = tp;
    }
    /* клиент и проект — в агентстве проекта (привязка) или вызывающего (новый проект); без агентства не заводим:
       суперадмин без своего агентства завёл бы клиента и проект «ничьими» */
    const agencyId = target ? target.agency_id : cp.agency_id;
    if (!agencyId) return json({ error: 'Не указано агентство: заводите проект из кабинета агентства' }, 400);
    /* откат: профиль, затем вход; если откат не удался — не молчим, иначе остался бы вход с известным паролем */
    const undo = async (uid: string) => {
      const { error: e1 } = await admin.from('profiles').delete().eq('id', uid);
      const { error: e2 } = await admin.auth.admin.deleteUser(uid);
      if (e1 || e2) console.error('provision-client: откат не удался', uid, e1?.message, e2?.message);
      return !(e1 || e2);
    };

    // 1) client auth account
    const { data: created, error: uErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { full_name: full_name ?? project.name, role: 'client' },
    });
    if (uErr || !created?.user) return json({ error: uErr?.message ?? 'createUser failed' }, 400);
    const uid = created.user.id;

    // 2) client profile
    const { error: pErr } = await admin.from('profiles').insert({
      id: uid, role: 'client', agency_id: agencyId,
      full_name: full_name ?? project.name, login: login ?? null,
    });
    if (pErr) {
      const { error: dErr } = await admin.auth.admin.deleteUser(uid);
      if (dErr) { console.error('provision-client: откат входа не удался', uid, dErr.message); return json({ error: 'Профиль клиента не создан, а вход удалить не удалось — сообщите администратору: ' + uid }, 500); }
      return json({ error: pErr.message }, 400);
    }

    // 3) project: create new (default) or attach to existing project.id
    let proj;
    if (target) {
      // client_id is null — повторная проверка в самом запросе: между проверкой и записью клиента могли привязать
      const { data, error } = await admin.from('projects')
        .update({ client_id: uid }).eq('id', target.id).is('client_id', null)
        .select().maybeSingle();
      if (error || !data) {
        if (!await undo(uid)) return json({ error: 'Клиент не привязан, а его вход удалить не удалось — сообщите администратору: ' + uid }, 500);
        return json({ error: error?.message ?? 'У проекта уже есть клиент' }, error ? 400 : 409);
      }
      proj = data;
    } else {
      const total = project.stages_total ??
        ({ SMM: 6, PROD: 9, DESIGN: 4 } as Record<string, number>)[project.service ?? 'SMM'] ?? 6;
      const { data, error } = await admin.from('projects').insert({
        agency_id: agencyId, client_id: uid, name: project.name,
        logo: (project.name as string)[0]?.toUpperCase() ?? '?',
        logo_url: project.logo_url ?? null, category: project.category ?? '—',
        service: project.service ?? 'SMM', pct: 0, stages_done: 0, stages_total: total,
        status: 'active',
      }).select().single();
      if (error) {
        if (!await undo(uid)) return json({ error: 'Проект не создан, а вход клиента удалить не удалось — сообщите администратору: ' + uid }, 500);
        return json({ error: error.message }, 400);
      }
      proj = data;
    }

    // создатель «свои проекты» — в команду нового проекта (без этого проект для него невидим)
    if (!target && proj && joinAsCreator(cp)) {
      const { error: mErr } = await admin.from('project_members')
        .upsert({ project_id: proj.id, member_id: cp.id }, { onConflict: 'project_id,member_id', ignoreDuplicates: true });
      if (mErr) console.error('provision-client: creator → project_members', mErr.message);
    }

    // seed real starter stages for a newly created project (editable later)
    if (!target && proj) {
      const STAGE_SETS: Record<string, string[]> = {
        SMM:    ['Бриф и доступы','Анализ конкурентов','Контент-план','Дизайн макетов','Съёмка / продакшн','Публикации и таргет'],
        PROD:   ['Бриф','Сценарий','Раскадровка','Препродакшн','Съёмка','Монтаж','Цветокор','Правки','Сдача'],
        DESIGN: ['Бриф','Концепт','Дизайн','Сдача'],
      };
      const names = STAGE_SETS[project.service ?? 'SMM'] ?? STAGE_SETS.SMM;
      await admin.from('project_stages').insert(
        names.map((n, i) => ({ project_id: proj.id, idx: i, name: n, status: i === 0 ? 'active' : 'wait' })));
    }

    return json({ project: proj, client: { id: uid, email, login } }, 201);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
