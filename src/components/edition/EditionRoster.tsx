import { useCallback, useEffect, useMemo, useState } from 'react';
import { assignStudentToGroup, fetchEditionGroups, removeStudent, type EditionGroup } from '../../services/courseAdmin';
import { fetchRosterSuggestions } from '../../services/schedules';
import { fetchTeacherRoster, type RosterStudent } from '../../services/teacher';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useLiveRefresh } from '../../hooks/useLiveRefresh';

const card = { background: 'var(--bg-primary)', border: '1px solid var(--border)', borderRadius: '0.9rem' } as const;
const btn = 'pn-btn pn-btn-sm';
const STATUS: Record<string, string> = { active: 'Activo', waitlisted: 'En espera', completed: 'Aprobado', failed: 'No aprobado', dropped: 'Baja', pending_payment: 'Pago pendiente' };
const OCCUPIES = ['active', 'pending_payment', 'completed'];

type Section = { key: string; title: string; hint?: string; warn?: boolean; rows: RosterStudent[]; capacity?: number | null };

// Estudiantes de la edición agrupados por grupo, con cupos, avance y asistencia.
// Admin: ve toda la edición y cambia grupos / da de baja. Principal: ve toda la edición. Docente: solo su grupo.
export default function EditionRoster({ offeringId }: { offeringId: string }) {
  const { roles } = useAuth();
  const isAdmin = roles.includes('admin');
  const [rows, setRows] = useState<RosterStudent[]>([]);
  const [groups, setGroups] = useState<EditionGroup[]>([]);
  const [suggestions, setSuggestions] = useState<Record<string, string>>({});
  const [showDropped, setShowDropped] = useState(false);
  const [filter, setFilter] = useState('');
  const toast = useToast();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [r, g, sg] = await Promise.all([fetchTeacherRoster(offeringId, null), fetchEditionGroups(offeringId), fetchRosterSuggestions(offeringId)]);
    setRows(r.data);
    setGroups(g);
    setSuggestions(sg);
    if (r.error) toast.error(r.error);
    setLoading(false);
  }, [offeringId]);

  useEffect(() => {
    void load();
  }, [load]);
  useLiveRefresh(['enrollments', 'attendance'], () => void load());

  const changeGroup = async (row: RosterStudent, groupId: string) => {
    const error = await assignStudentToGroup(row.enrollment_id, groupId || null);
    toast.result(error, row.status === 'waitlisted' && groupId ? 'Agregado al grupo y activado.' : 'Grupo actualizado.');
    await load();
  };

  const drop = async (row: RosterStudent) => {
    const reason = window.prompt(`Motivo para dar de baja a ${row.full_name}:`);
    if (!reason?.trim()) return;
    const error = await removeStudent(row.enrollment_id, reason.trim());
    toast.result(error, 'Estudiante dado de baja.');
    await load();
  };

  const sections = useMemo<Section[]>(() => {
    const q = filter.trim().toLowerCase();
    const match = (r: RosterStudent) => !q || r.full_name.toLowerCase().includes(q) || (r.email ?? '').toLowerCase().includes(q);
    const live = rows.filter((r) => r.status !== 'dropped' && r.status !== 'waitlisted' && match(r));
    const out: Section[] = groups.map((g) => ({
      key: g.id,
      title: g.name,
      hint: [g.schedule_label, g.capacity ? `cupo ${g.capacity}` : ''].filter(Boolean).join(' · '),
      capacity: g.capacity ?? null,
      rows: live.filter((r) => r.group_id === g.id),
    }));
    const unassigned = live.filter((r) => !r.group_id || !groups.some((g) => g.id === r.group_id));
    const waitlist = rows.filter((r) => r.status === 'waitlisted' && match(r));
    if (unassigned.length) out.push({ key: 'none', title: 'Sin grupo', hint: isAdmin ? 'Asígnalos a un grupo para que vean sus clases y tareas' : undefined, warn: true, rows: unassigned });
    if (waitlist.length) out.push({ key: 'wait', title: 'Lista de espera', hint: isAdmin ? 'Elige un grupo para agregarlos y activarlos' : undefined, warn: true, rows: waitlist });
    if (showDropped) out.push({ key: 'drop', title: 'Bajas', rows: rows.filter((r) => r.status === 'dropped' && match(r)) });
    // el docente solo ve sus grupos; admin y principal ven todos aunque estén vacíos
    return out.filter((s) => s.rows.length > 0 || (isAdmin && groups.some((g) => g.id === s.key)));
  }, [rows, groups, filter, showDropped, isAdmin]);

  const occupied = (gid: string) => rows.filter((r) => r.group_id === gid && OCCUPIES.includes(r.status ?? 'active')).length;
  const total = rows.filter((r) => OCCUPIES.includes(r.status ?? 'active')).length;
  const waiting = rows.filter((r) => r.status === 'waitlisted').length;
  const noGroup = rows.filter((r) => OCCUPIES.includes(r.status ?? 'active') && !r.group_id).length;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <strong>{total} inscritos</strong>
        <span style={{ color: 'var(--text-muted)' }}>{waiting} en espera</span>
        {noGroup > 0 && isAdmin && <span style={{ color: '#9A3412' }}>⚠ {noGroup} sin grupo</span>}
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar por nombre o correo" aria-label="Buscar estudiante"
          className="px-3 py-1.5 rounded-lg text-sm" style={{ border: '1px solid var(--border)', background: 'var(--bg-primary)' }} />
        <label className="flex items-center gap-2"><input type="checkbox" checked={showDropped} onChange={(e) => setShowDropped(e.target.checked)} /> Mostrar bajas</label>
      </div>

      {loading ? <p className="text-sm">Cargando…</p> : sections.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          {rows.length === 0 ? 'Todavía no hay estudiantes en esta edición (o aún no tienes un grupo asignado).' : 'Nadie coincide con la búsqueda.'}
        </p>
      ) : sections.map((sec) => (
        <section key={sec.key} aria-label={sec.title} className="grid gap-2">
          <h3 className="m-0 flex flex-wrap items-baseline gap-2 text-base font-bold" style={{ fontFamily: 'var(--font-heading)', color: sec.warn ? '#9A3412' : 'var(--text-primary)' }}>
            {sec.title}
            <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
              {groups.some((g) => g.id === sec.key) ? `${occupied(sec.key)}${sec.capacity ? ` / ${sec.capacity}` : ''} estudiantes` : `${sec.rows.length}`}
              {sec.hint ? ` · ${sec.hint}` : ''}
            </span>
          </h3>
          {sec.rows.length === 0 ? (
            <p className="m-0 text-sm" style={{ color: 'var(--text-muted)' }}>Este grupo todavía no tiene estudiantes.</p>
          ) : (
            <ul className="grid gap-2 m-0 p-0 list-none">
              {sec.rows.map((r) => (
                <li key={r.enrollment_id} className="p-3 rounded-xl flex flex-wrap items-center justify-between gap-3" style={card}>
                  <span className="text-sm min-w-0">
                    <strong>{r.full_name}</strong> <span style={{ color: 'var(--text-muted)' }}>{r.email}</span>
                    <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                      {STATUS[r.status ?? 'active']} · avance {Math.round(r.progress_pct)}% · asistencia {Math.round(r.attendance_pct)}%
                    </span>
                    {suggestions[r.enrollment_id] && (
                      <span className="block text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>💡 {suggestions[r.enrollment_id]}</span>
                    )}
                  </span>
                  {isAdmin && r.status !== 'dropped' && (
                    <span className="flex flex-wrap items-center gap-2">
                      <select className="px-2 py-1 rounded border border-gray-300 text-xs" value={r.group_id ?? ''} onChange={(e) => void changeGroup(r, e.target.value)} aria-label={`Grupo de ${r.full_name}`}>
                        <option value="">Sin grupo</option>
                        {groups.map((g) => {
                          const full = g.capacity != null && occupied(g.id) >= g.capacity && r.group_id !== g.id;
                          return <option key={g.id} value={g.id}>{g.name}{full ? ' (lleno)' : ''}</option>;
                        })}
                      </select>
                      <button type="button" className={btn} style={{ border: '1px solid var(--border)' }} onClick={() => void drop(r)}>Dar de baja</button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
