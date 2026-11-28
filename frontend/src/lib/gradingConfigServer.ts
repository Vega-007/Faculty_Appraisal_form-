import { supabaseAdmin } from './supabaseAdmin';
import { GradingConfig } from '@/types/appraisal';
import { DEFAULT_GRADING_CONFIG } from './scoring';
import { DEFAULT_SCHEMA_CRITERIA } from './initialData';

const SYSTEM_CONFIG_AUDIT_ID = 'SYSTEM_GRADING_CONFIG';

function withDefaultCriteria(cfg: GradingConfig): GradingConfig {
  return {
    ...DEFAULT_GRADING_CONFIG,
    ...cfg,
    categoryMaxScores: {
      ...DEFAULT_GRADING_CONFIG.categoryMaxScores,
      ...(cfg.categoryMaxScores || {}),
    },
    designationThresholds: {
      Professor: {
        ...DEFAULT_GRADING_CONFIG.designationThresholds.Professor,
        ...(cfg.designationThresholds?.Professor || {}),
      },
      'Associate Professor': {
        ...DEFAULT_GRADING_CONFIG.designationThresholds['Associate Professor'],
        ...(cfg.designationThresholds?.['Associate Professor'] || {}),
      },
      'Assistant Professor': {
        ...DEFAULT_GRADING_CONFIG.designationThresholds['Assistant Professor'],
        ...(cfg.designationThresholds?.['Assistant Professor'] || {}),
      },
    },
    criteria:
      Array.isArray(cfg.criteria) && cfg.criteria.length > 0
        ? cfg.criteria
        : DEFAULT_SCHEMA_CRITERIA,
  };
}

/**
 * Loads the authoritative GradingConfig from Supabase.
 * Checks `public.grading_config` first, then falls back cleanly to `audit_logs` system config record,
 * then falls back to DEFAULT_GRADING_CONFIG.
 */
export async function loadServerGradingConfig(): Promise<GradingConfig> {
  if (!supabaseAdmin) {
    return withDefaultCriteria(DEFAULT_GRADING_CONFIG);
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('grading_config')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (!error && data) {
      return withDefaultCriteria({
        version: data.version || '2025.1',
        categoryMaxScores: data.category_max_scores,
        designationThresholds: data.designation_thresholds,
        criteria: data.criteria,
        updatedBy: data.updated_by,
        updatedAt: data.updated_at,
      });
    }
  } catch {
    // Table may not exist yet; fall through to audit_logs system config
  }

  try {
    const { data: sysRow, error: sysErr } = await supabaseAdmin
      .from('audit_logs')
      .select('details, timestamp, performed_by')
      .eq('id', SYSTEM_CONFIG_AUDIT_ID)
      .maybeSingle();

    if (!sysErr && sysRow?.details) {
      const parsed = JSON.parse(sysRow.details) as GradingConfig;
      return withDefaultCriteria({
        ...parsed,
        updatedAt: parsed.updatedAt || sysRow.timestamp,
        updatedBy: parsed.updatedBy || sysRow.performed_by,
      });
    }
  } catch {
    // Fall back to defaults
  }

  return withDefaultCriteria(DEFAULT_GRADING_CONFIG);
}

/**
 * Persists the authoritative GradingConfig in Supabase.
 */
export async function saveServerGradingConfig(
  config: GradingConfig,
  updatedBy: string = 'Chairman'
): Promise<{ saved: GradingConfig; storage: 'grading_config' | 'audit_logs' | 'memory' }> {
  const nowIso = new Date().toISOString();
  const normalized = withDefaultCriteria({
    ...config,
    updatedBy,
    updatedAt: nowIso,
  });

  if (!supabaseAdmin) {
    return { saved: normalized, storage: 'memory' };
  }

  try {
    const { error } = await supabaseAdmin.from('grading_config').upsert(
      {
        id: 'default',
        category_max_scores: normalized.categoryMaxScores,
        designation_thresholds: normalized.designationThresholds,
        criteria: normalized.criteria || [],
        updated_by: updatedBy,
        updated_at: nowIso,
      },
      { onConflict: 'id' }
    );
    if (!error) {
      return { saved: normalized, storage: 'grading_config' };
    }
  } catch {
    // Fall back to audit_logs storage
  }

  try {
    const { error } = await supabaseAdmin.from('audit_logs').upsert(
      {
        id: SYSTEM_CONFIG_AUDIT_ID,
        timestamp: nowIso,
        performed_by: updatedBy,
        role: 'ADMIN_CHAIRMAN',
        action: 'SYSTEM_GRADING_CONFIG',
        details: JSON.stringify(normalized),
      },
      { onConflict: 'id' }
    );
    if (!error) {
      return { saved: normalized, storage: 'audit_logs' };
    }
  } catch (e) {
    console.warn('Failed saving grading config to audit_logs fallback:', e);
  }

  return { saved: normalized, storage: 'memory' };
}
