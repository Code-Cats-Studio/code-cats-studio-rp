// Utilidades puras para asociar módulos/secciones y sesiones en vivo al grupo de cada docente.
// Sin dependencias de Vite ni Supabase para poder probarse directo con node --test.

export interface GroupDescriptor {
  group_id: string;
  name: string;
  teacher_name: string | null;
}

const STOP_WORDS = new Set([
  'grupo',
  'group',
  'curso',
  'clase',
  'clases',
  'modulo',
  'modulos',
  'edicion',
  'turno',
  'horario',
  'docente',
  'profesor',
  'profesora',
  'prof',
  'profe',
  'mr',
  'sr',
  'sra',
  'ing',
  'lic',
  'dr',
  'dra',
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'con',
  'para',
  'por',
  'en',
  'y',
]);

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokenize(text: string): string[] {
  const norm = normalizeText(text);
  return norm ? norm.split(' ') : [];
}

/**
 * Intenta identificar a qué grupo pertenece un módulo/sección comparando su título
 * con el nombre de cada grupo y el nombre de su docente.
 * Devuelve el grupo SOLO si hay una coincidencia inequívoca (exactamente 1 grupo).
 */
export function matchSectionGroup<G extends GroupDescriptor>(
  sectionTitle: string,
  groups: G[],
  courseTitle?: string,
): G | null {
  if (!sectionTitle || groups.length === 0) return null;

  const courseTokens = new Set(tokenize(courseTitle ?? ''));
  const secNorm = normalizeText(sectionTitle);
  const secTokens = tokenize(sectionTitle).filter(
    (t) => t.length >= 3 && !STOP_WORDS.has(t) && !courseTokens.has(t),
  );

  if (!secNorm || secTokens.length === 0) return null;

  const matches: G[] = [];

  for (const g of groups) {
    const groupNameNorm = normalizeText(g.name);
    const phraseMatch =
      groupNameNorm.length >= 3 && ` ${secNorm} `.includes(` ${groupNameNorm} `);

    const rawGroupTokens = [
      ...tokenize(g.name),
      ...tokenize(g.teacher_name ?? ''),
    ];
    const groupTokens = [...new Set(rawGroupTokens)].filter(
      (t) => t.length >= 3 && !STOP_WORDS.has(t) && !courseTokens.has(t),
    );

    const tokenMatch = groupTokens.some((gt) =>
      secTokens.some(
        (st) =>
          st === gt ||
          (st.length >= 4 && gt.length >= 4 && (st.startsWith(gt) || gt.startsWith(st))),
      ),
    );

    if (phraseMatch || tokenMatch) {
      matches.push(g);
    }
  }

  return matches.length === 1 ? matches[0] : null;
}

/**
 * Filtra las secciones visibles para un estudiante inscrito en `myGroupId`.
 * Conserva módulos compartidos (sin dueño único) y los del grupo del estudiante.
 * Si el filtrado dejara vacío el curso, devuelve todas las secciones como resguardo.
 */
export function filterSectionsForGroup<S extends { title: string; order: number }>(
  sections: S[],
  groups: GroupDescriptor[],
  myGroupId: string | null | undefined,
  courseTitle?: string,
): S[] {
  if (!myGroupId || groups.length === 0) return sections;

  const filtered = sections.filter((s) => {
    const owner = matchSectionGroup(s.title, groups, courseTitle);
    return owner === null || owner.group_id === myGroupId;
  });

  if (filtered.length === 0) return sections;
  if (filtered.length < sections.length) {
    return filtered.map((s, idx) => ({ ...s, order: idx + 1 }));
  }
  return sections;
}

/**
 * Filtra sesiones en vivo para que pertenezcan únicamente a `allowedGroupIds`
 * (y opcionalmente a sesiones de toda la edición con `group_id === null`).
 */
export function filterSessionsForGroups<T extends { group_id: string | null }>(
  sessions: T[],
  allowedGroupIds: string[],
  includeEditionWide = false,
): T[] {
  if (allowedGroupIds.length === 0) {
    return includeEditionWide ? sessions.filter((s) => s.group_id === null) : [];
  }
  return sessions.filter(
    (s) =>
      (s.group_id !== null && allowedGroupIds.includes(s.group_id)) ||
      (includeEditionWide && s.group_id === null),
  );
}
