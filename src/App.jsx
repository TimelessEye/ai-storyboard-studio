import { useState } from 'react'
import StepIndicator from './components/StepIndicator'
import { useRef } from 'react'
import { useCallback } from 'react'
import Step1StyleSelect from './components/Step1StyleSelect'
import Step2ScriptInput from './components/Step2ScriptInputClean'
import Step3Analysis from './components/Step3Analysis'
import Step4ScriptEdit from './components/Step4ScriptEditFinal'
import Step5Studio from './components/Step5Studio'
import { buildProjectValidationReport } from './utils/renderValidation'
import { recomputeProjectRenderStates } from './utils/renderState'
import {
  assessVariantAuthority,
  buildNormalizedVariantBundle,
  buildNormalizedVariantSuggestion,
  normalizeVariantActivationEvidence,
} from './utils/variantPolicy'
import {
  buildSceneReviewRequiredFields,
  inferSceneRefreshStatus,
  normalizeBoundarySource,
  normalizeDirtyFields,
  normalizeRefreshStatus,
  normalizeReviewRequiredFields,
  normalizeSceneAuthorityStatus,
  sanitizeBackgroundPresence,
  sanitizeCastHintValues,
  sceneHasText,
} from './utils/sceneWorkflow'
import { materializeCharacterSheetAuthority } from './utils/characterSheetAuthorityV2'
import { mapAuthorityDecisionToProjectionStateful } from './utils/characterSheetStabilizer'
import {
  createCreativeDraftSourceScriptHash,
  getSourceBackedReviewDisplayCandidate,
  mergeCharacterSheetCreativeDrafts,
} from './utils/characterSheetCreativeDrafts'

const STEP_NAMES = ['스타일 선택', '대본 입력', '인물장소 분석', '대본 편집', '스튜디오']
const VALID_STEP_NUMBERS = new Set([1, 2, 3, 4, 5])
const GEMINI_PROVIDER_ROUTE = 'Gemini Developer API (generativelanguage.googleapis.com)'
const ENV_GEMINI_API_KEY = (import.meta.env.VITE_GEMINI_API_KEY || '').trim()
const LOW_INFORMATION_STYLING_UNKNOWN_RE = /^Unknown:\s*stable\s+(?:hair|silhouette|footwear)\s+anchor\b/i

const initialProjectData = {
  schema_version: '1.9.0',
  style: null,
  ratio: '16:9',
  customImagePreviews: [],
  customPalette: [],
  customStyleDescription: '',
  script: '',
  backgrounds: [{ id: 'bg_1', description: '' }],
  characters: [],
  locations: [],
  inferredLocations: [],
  spatialGroups: [],
  props: [],
  scenes: [],
}

function normalizeAliases(value) {
  if (!Array.isArray(value)) return []
  return Array.from(new Set(
    value
      .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
      .filter(Boolean)
  ))
}

function normalizeDiagnosticText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function cleanMigratedCharacterSheet(character = {}, context = {}) {
  const materialized = materializeCharacterSheetAuthority(character, {
    detailTier: character?.characterSheetPrincipleState?.detailTier || '',
  })
  const approvedBiometric = materialized.approvedPrompt?.biometric || ''
  const approvedStyling = materialized.approvedPrompt?.styling || ''
  const lowInfoStylingUnknown = LOW_INFORMATION_STYLING_UNKNOWN_RE.test(character.sheet_unknown_styling_en || '')
    || LOW_INFORMATION_STYLING_UNKNOWN_RE.test(character.sheet_styling_summary_en || '')
  const baseKey = (character.base_styling_core_en || '').trim().toLowerCase()
  const stylingDescriptionKey = (character.styling_description_en || '').trim().toLowerCase()
  const sheetBaseKey = (character.sheet_base_styling_en || '').trim().toLowerCase()
  const stylingSummaryKey = (character.sheet_styling_summary_en || '').trim().toLowerCase()
  const persistedDiagnostics = (
    character?.characterSheetAuthorityV2 && typeof character.characterSheetAuthorityV2 === 'object'
  )
    ? (character.characterSheetAuthorityV2.diagnostics || {})
    : {}
  const reviewDisplay = {
    biometric: normalizeDiagnosticText(
      materialized?.diagnostics?.reviewDisplay?.biometric
      || persistedDiagnostics?.reviewDisplay?.biometric
      || ''
    ),
    styling: normalizeDiagnosticText(
      materialized?.diagnostics?.reviewDisplay?.styling
      || persistedDiagnostics?.reviewDisplay?.styling
      || ''
    ),
  }
  const candidateDisplay = {
    biometric: normalizeDiagnosticText(
      materialized?.diagnostics?.candidateDisplay?.biometric
      || reviewDisplay.biometric
      || persistedDiagnostics?.candidateDisplay?.biometric
      || ''
    ),
    styling: normalizeDiagnosticText(
      materialized?.diagnostics?.candidateDisplay?.styling
      || reviewDisplay.styling
      || persistedDiagnostics?.candidateDisplay?.styling
      || ''
    ),
  }
  const creativeDrafts = mergeCharacterSheetCreativeDrafts(
    character?.characterSheetCreativeDrafts || null,
    null,
    {
      character,
      characterId: character?.id || '',
      characterName: character?.name || '',
      sourceScriptHash: normalizeDiagnosticText(context?.sourceScriptHash || ''),
      detailTier: character?.characterSheetPrincipleState?.detailTier || '',
    }
  )
  const sourceBackedStylingReview = getSourceBackedReviewDisplayCandidate({
    ...character,
    characterSheetCreativeDrafts: creativeDrafts,
  }, 'styling', {
    characterId: character?.id || '',
    characterName: character?.name || '',
    detailTier: character?.characterSheetPrincipleState?.detailTier || '',
  })
  const enrichedReviewDisplay = {
    ...reviewDisplay,
    styling: approvedStyling ? reviewDisplay.styling : (reviewDisplay.styling || sourceBackedStylingReview.reviewSummary || ''),
  }
  const enrichedCandidateDisplay = {
    ...candidateDisplay,
    styling: approvedStyling ? candidateDisplay.styling : (candidateDisplay.styling || sourceBackedStylingReview.reviewSummary || ''),
  }
  const diagnostics = {
    ...(materialized?.diagnostics && typeof materialized.diagnostics === 'object' ? materialized.diagnostics : {}),
    reviewDisplay: enrichedReviewDisplay,
    candidateDisplay: enrichedCandidateDisplay,
    sourceBackedReviewDisplay: {
      ...(materialized?.diagnostics?.sourceBackedReviewDisplay || {}),
      styling: sourceBackedStylingReview.hasCandidate
        ? {
          reviewSummary: sourceBackedStylingReview.reviewSummary,
          displayProvenance: sourceBackedStylingReview.displayProvenance,
          sourcePass: sourceBackedStylingReview.sourcePass,
          candidateIds: sourceBackedStylingReview.candidateIds,
          evidenceBlockIds: sourceBackedStylingReview.evidenceBlockIds,
          authorityLevel: 'review_only',
        }
        : null,
    },
  }
  return {
    ...character,
    biometric_description_en: approvedBiometric || '',
    sheet_biometric_description_en: approvedBiometric || '',
    sheet_biometric_summary_en: approvedBiometric || '',
    sheet_identity_summary_en: approvedBiometric || '',
    base_styling_core_en: approvedStyling || '',
    styling_description_en: '',
    sheet_base_styling_en: '',
    sheet_unknown_styling_en: lowInfoStylingUnknown ? '' : (character.sheet_unknown_styling_en || ''),
    sheet_styling_summary_en: '',
    characterSheetBiometricProjection: mapAuthorityDecisionToProjectionStateful({
      axis: 'biometric',
      previousProjection: character?.characterSheetBiometricProjection,
      decision: materialized.biometricDecision,
      materialized,
      character,
    }),
    characterSheetVariantProjection: mapAuthorityDecisionToProjectionStateful({
      axis: 'styling',
      previousProjection: character?.characterSheetVariantProjection,
      decision: materialized.stylingDecision,
      materialized,
      character,
    }),
    characterSheetAuthorityV2: {
      diagnostics,
      runFlags: materialized.runFlags,
    },
    characterSheetCreativeDrafts: creativeDrafts,
  }
}

function inferPropKind(prop = {}) {
  const explicitKind = typeof prop.kind === 'string' ? prop.kind.trim().toLowerCase() : ''
  if (explicitKind) return explicitKind

  const haystack = [
    prop.name,
    prop.description_en,
    prop.asset_type,
  ].filter(Boolean).join(' ').toLowerCase()

  if (/\b(photo|photograph|portrait|picture|image)\b/.test(haystack)) return 'photo'
  if (/\b(document|letter|note|paper|page|postcard)\b/.test(haystack)) return 'document'
  if (/\b(book|books|journal|diary|notebook)\b/.test(haystack)) return 'book'
  if (/\b(sign|banner|placard)\b/.test(haystack)) return 'sign'
  if (/\b(screen|monitor|display|tablet|phone|television|tv)\b/.test(haystack)) return 'screen'
  if (/\b(poster|flyer)\b/.test(haystack)) return 'poster'
  return 'generic'
}

function inferPropClass(prop = {}) {
  const explicitClass = typeof prop.propClass === 'string'
    ? prop.propClass.trim().toLowerCase()
    : (typeof prop.prop_class === 'string' ? prop.prop_class.trim().toLowerCase() : '')
  if (['set_dressing', 'portable', 'vehicle'].includes(explicitClass)) return explicitClass

  const assetType = typeof prop.asset_type === 'string' ? prop.asset_type.trim().toLowerCase() : ''
  if (assetType === 'vehicle') return 'vehicle'

  const kind = inferPropKind(prop)
  if (['photo', 'document', 'book', 'sign', 'screen', 'poster'].includes(kind)) return 'portable'

  return 'portable'
}

function normalizeCarryForwardPolicy(value, propClass = 'portable') {
  const defaultsByClass = {
    portable: {
      presence: 'carry_if_unbroken',
      holder: 'carry_if_unbroken',
      location: 'carry_if_unbroken',
      visibleFace: 'local_only',
      visualContent: 'persist_until_replaced',
      condition: 'carry_if_unbroken',
    },
    set_dressing: {
      presence: 'carry_if_unbroken',
      holder: 'local_only',
      location: 'carry_if_unbroken',
      visibleFace: 'local_only',
      visualContent: 'persist_until_replaced',
      condition: 'carry_if_unbroken',
    },
    vehicle: {
      presence: 'carry_if_unbroken',
      holder: 'local_only',
      location: 'carry_if_unbroken',
      visibleFace: 'local_only',
      visualContent: 'persist_until_replaced',
      condition: 'carry_if_unbroken',
    },
  }
  const defaults = defaultsByClass[propClass] || defaultsByClass.portable

  return {
    ...defaults,
    ...(value && typeof value === 'object' ? value : {}),
  }
}

function normalizeActivationEvidence(variant = {}) {
  const source = (variant.activationEvidence && typeof variant.activationEvidence === 'object')
    ? variant.activationEvidence
    : ((variant.metadata && typeof variant.metadata === 'object')
      ? variant.metadata
      : ((variant.activation && typeof variant.activation === 'object') ? variant.activation : {}))

  return normalizeVariantActivationEvidence({
    locationIds: source.locationIds || source.locations || source.location_names,
    timeOfDay: source.timeOfDay || source.time_of_day || source.times,
    keywords: source.keywords || source.textIncludes || source.text_includes,
    continuityModes: source.continuityModes || source.continuity_modes,
    priority: variant.priority ?? source.priority ?? 0,
  })
}

function normalizeEvidenceScenes(value) {
  if (!Array.isArray(value)) return []
  return Array.from(new Set(
    value
      .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
      .filter(Boolean)
  ))
}

function normalizeRemovableLayers(value) {
  if (!Array.isArray(value)) return []
  return value
    .map((layer, index) => {
      if (!layer || typeof layer !== 'object') return null
      const description = typeof layer.description_en === 'string' ? layer.description_en.trim() : ''
      if (!description) return null
      return {
        layer_id: typeof layer.layer_id === 'string' && layer.layer_id.trim()
          ? layer.layer_id.trim()
          : `layer_${index + 1}`,
        description_en: description,
        category: typeof layer.category === 'string' ? layer.category.trim() : '',
        evidenceScenes: normalizeEvidenceScenes(layer.evidenceScenes),
      }
    })
    .filter(Boolean)
}

function normalizeCameraDirective(value) {
  if (!value || typeof value !== 'object') return null
  const focusTargetId = typeof value.focus_target_id === 'string'
    ? value.focus_target_id.trim()
    : ''
  const focusTargetType = typeof value.focus_target_type === 'string'
    ? value.focus_target_type.trim().toLowerCase()
    : ''

  return {
    ...value,
    focus_target_id: focusTargetId,
    focus_target_type: focusTargetType,
  }
}

function normalizeRelationType(value) {
  const normalized = typeof value === 'string'
    ? value.trim().toLowerCase().replace(/[\s-]+/g, '_')
    : ''
  if (['located_on', 'located_at', 'looks_at', 'moves_toward', 'holds', 'boards'].includes(normalized)) {
    return normalized
  }
  return ''
}

function normalizeRelationTargetType(value) {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (['character', 'prop', 'location', 'vehicle'].includes(normalized)) return normalized
  return ''
}

function normalizeRelationAnchors(value) {
  if (!Array.isArray(value)) return []
  return value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null
      const subjectId = typeof entry.subject_id === 'string' ? entry.subject_id.trim() : ''
      const relation = normalizeRelationType(entry.relation)
      const targetId = typeof entry.target_id === 'string' ? entry.target_id.trim() : ''
      const targetType = normalizeRelationTargetType(entry.target_type)
      const anchor = typeof entry.anchor === 'string' ? entry.anchor.trim() : ''
      const strength = typeof entry.strength === 'string' ? entry.strength.trim() : ''

      if (!subjectId && !relation && !targetId && !targetType && !anchor && !strength) return null

      return {
        subject_id: subjectId,
        relation,
        target_id: targetId,
        target_type: targetType,
        anchor,
        strength,
      }
    })
    .filter(Boolean)
}

function normalizeContainmentVisibility(value) {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (['hidden', 'partially_visible', 'fully_visible'].includes(normalized)) return normalized
  return ''
}

function normalizeContainmentAnchors(value) {
  if (!Array.isArray(value)) return []
  return value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null
      const containerId = typeof entry.container_id === 'string' ? entry.container_id.trim() : ''
      const containedId = typeof entry.contained_id === 'string' ? entry.contained_id.trim() : ''
      const containedType = normalizeRelationTargetType(entry.contained_type || 'prop') || 'prop'
      const visibility = normalizeContainmentVisibility(entry.visibility)
      const anchor = typeof entry.anchor === 'string' ? entry.anchor.trim() : ''
      if (!containerId && !containedId && !visibility && !anchor) return null
      return {
        container_id: containerId,
        contained_id: containedId,
        contained_type: containedType,
        visibility,
        anchor,
      }
    })
    .filter(Boolean)
}

function normalizeVariantBundle(variant = {}) {
  const hasAuthoredActivationEvidence = Boolean(variant.activationEvidence && typeof variant.activationEvidence === 'object')
    || Boolean(variant.metadata && typeof variant.metadata === 'object')
    || Boolean(variant.activation && typeof variant.activation === 'object')
  const fallbackOwner = typeof variant.generatedBy === 'string' && variant.generatedBy.trim()
    ? variant.generatedBy.trim()
    : (variant.description_en ? (hasAuthoredActivationEvidence ? 'user' : 'legacy') : 'legacy')

  return {
    ...buildNormalizedVariantBundle(variant, fallbackOwner),
    aliases: normalizeAliases(variant.aliases),
    evidenceScenes: normalizeEvidenceScenes(variant.evidenceScenes),
  }
}

function normalizeVariantSuggestion(variant = {}) {
  const fallbackOwner = typeof variant.generatedBy === 'string' && variant.generatedBy.trim()
    ? variant.generatedBy.trim()
    : 'legacy'
  return {
    ...normalizeVariantBundle(buildNormalizedVariantSuggestion(variant, fallbackOwner)),
  }
}

// 구버전 JSON 로드 시 새 필드를 초기화하는 마이그레이션 함수
export function migrateProjectData(data) {
  if (!data || typeof data !== 'object') return initialProjectData
  const migrated = { ...initialProjectData, ...data }
  migrated.schema_version = '1.9.0'
  const sourceScriptHash = createCreativeDraftSourceScriptHash(migrated.script || '')
  const rawScenes = Array.isArray(data.scenes) ? data.scenes : []

  // ── Props: visual_content 신규 필드 ───────────────────────────────────────
  migrated.props = Array.isArray(data.props) ? data.props.map(p => ({
    ...p,
    asset_type:     p.asset_type     || 'prop',
    visual_content: p.visual_content ?? '',
    visualContentKey: p.visualContentKey ?? p.visual_content ?? '',
    aliases: normalizeAliases(p.aliases),
    kind: inferPropKind(p),
    propClass: inferPropClass(p),
    requiresFaceStateWhenPresent: typeof p.requiresFaceStateWhenPresent === 'boolean'
      ? p.requiresFaceStateWhenPresent
      : ['photo', 'document'].includes(inferPropKind(p)),
    carryForwardPolicy: normalizeCarryForwardPolicy(p.carryForwardPolicy, inferPropClass(p)),
    variants: Array.isArray(p.variants) ? p.variants : [],
  })) : []

  // ── Characters: biometric/styling 분리 마이그레이션 ───────────────────────
  // v1.3.0 이전: description 단일 필드 → biometric_description_en에 전체 이관.
  // styling_description_en은 빈 문자열로 초기화 (Step 3 재분석 권장).
  // getFullDescription()이 구형 description을 폴백으로 지원하므로 하위호환 보장.
  migrated.characters = (Array.isArray(data.characters) ? data.characters : []).map(c => ({
    ...(() => {
      const baseStylingCore = typeof c.base_styling_core_en === 'string'
      ? c.base_styling_core_en
      : (c.styling_description_en ?? '')
      const stylingDescription = c.styling_description_en ?? (c.base_styling_core_en ?? '')
      const canonicalBase = typeof baseStylingCore === 'string' && baseStylingCore.trim()
        ? baseStylingCore
        : stylingDescription
      const normalizedVariants = (Array.isArray(c.variants) ? c.variants : []).map(normalizeVariantBundle)
      const normalizedSuggestions = (
        Array.isArray(c.variantSuggestions)
          ? c.variantSuggestions
          : (Array.isArray(c.generated_variants) ? c.generated_variants : [])
      ).map(normalizeVariantSuggestion)

      const authoritativeVariants = []
      const demotedSuggestions = []
      normalizedVariants.forEach((variant) => {
        const assessment = assessVariantAuthority({
          variant,
          baseDescription: canonicalBase,
          scenes: rawScenes,
          character: c,
        })
        if (assessment.eligible) {
          authoritativeVariants.push(assessment.normalizedVariant)
          return
        }
        demotedSuggestions.push({
          ...normalizeVariantSuggestion(assessment.normalizedVariant),
          reviewStatus: 'review_required',
          gateReasons: assessment.reasons,
        })
      })

      const mergedSuggestions = [...normalizedSuggestions, ...demotedSuggestions]
      const dedupedSuggestions = Array.from(
        new Map(
          mergedSuggestions.map((variant) => {
            const key = `${variant.variant_id || ''}::${variant.description_en || ''}`
            return [key, variant]
          })
        ).values()
      )

      return cleanMigratedCharacterSheet({
        ...c,
        biometric_description_en: c.biometric_description_en ?? (c.description || ''),
        base_styling_core_en: canonicalBase,
        styling_description_en: stylingDescription,
        removable_layers: normalizeRemovableLayers(c.removable_layers ?? c.removableLayers),
        baseStyleReviewRequired: typeof c.baseStyleReviewRequired === 'boolean'
      ? c.baseStyleReviewRequired
      : !(typeof c.base_styling_core_en === 'string'),
        aliases: normalizeAliases(c.aliases),
        variants: authoritativeVariants,
        variantSuggestions: dedupedSuggestions,
      }, {
        sourceScriptHash,
      })
    })(),
  }))

  // ── Scenes: 신규 필드 초기화 ─────────────────────────────────────────────
  migrated.scenes = (Array.isArray(data.scenes) ? data.scenes : []).map(s => {
    const rawFocusCharacters = Array.isArray(s.focusCharacters) ? s.focusCharacters : []
    const rawSupportingCharacters = Array.isArray(s.supportingCharacters) ? s.supportingCharacters : []
    const rawOffscreenCharacters = Array.isArray(s.offscreenCharacters) ? s.offscreenCharacters : []
    const rawBackgroundPresence = typeof s.backgroundPresence === 'string' ? s.backgroundPresence : ''
    const sanitizedFocusCharacters = sanitizeCastHintValues(rawFocusCharacters)
    const sanitizedSupportingCharacters = sanitizeCastHintValues(rawSupportingCharacters)
    const sanitizedOffscreenCharacters = sanitizeCastHintValues(rawOffscreenCharacters)
    const sanitizedBackgroundPresence = sanitizeBackgroundPresence(rawBackgroundPresence)
    const parserDebugPayload = (
      sanitizedFocusCharacters.length !== rawFocusCharacters.length
      || sanitizedSupportingCharacters.length !== rawSupportingCharacters.length
      || sanitizedOffscreenCharacters.length !== rawOffscreenCharacters.length
      || sanitizedBackgroundPresence !== (rawBackgroundPresence || '').trim()
    )
      ? {
          rawParserBlocks: {
            ...((s.debug && typeof s.debug === 'object' && s.debug.rawParserBlocks && typeof s.debug.rawParserBlocks === 'object')
              ? s.debug.rawParserBlocks
              : {}),
            migrationCanonicalization: {
              fields: {
                focus_characters: rawFocusCharacters.join(' | '),
                supporting_characters: rawSupportingCharacters.join(' | '),
                offscreen_characters: rawOffscreenCharacters.join(' | '),
                background_presence: rawBackgroundPresence,
              },
              pollutedFields: [
                ...(sanitizedFocusCharacters.length !== rawFocusCharacters.length ? ['focusCharacters'] : []),
                ...(sanitizedSupportingCharacters.length !== rawSupportingCharacters.length ? ['supportingCharacters'] : []),
                ...(sanitizedOffscreenCharacters.length !== rawOffscreenCharacters.length ? ['offscreenCharacters'] : []),
                ...(sanitizedBackgroundPresence !== (rawBackgroundPresence || '').trim() ? ['backgroundPresence'] : []),
              ],
            },
          },
        }
      : (s.debug && typeof s.debug === 'object' ? s.debug : undefined)

    return {
      ...s,
      is_manually_edited: s.is_manually_edited ?? false,
      props_in_scene:     Array.isArray(s.props_in_scene) ? s.props_in_scene : [],
      sceneGroupId: typeof s.sceneGroupId === 'string'
        ? s.sceneGroupId.trim()
        : (typeof s.scene_group_id === 'string' ? s.scene_group_id.trim() : ''),
      continuityMode: typeof s.continuityMode === 'string'
        ? s.continuityMode.trim()
        : (typeof s.continuity_mode === 'string' ? s.continuity_mode.trim() : ''),
      variant_assignments: (s.variant_assignments && typeof s.variant_assignments === 'object') ? s.variant_assignments : {},
      // v1.2.0
      camera_directive: normalizeCameraDirective(s.camera_directive),
      physical_interactions: Array.isArray(s.physical_interactions)
        ? s.physical_interactions.map(pi => ({
            ...pi,
            prop_face: pi.prop_face ?? '', // v1.4.0: 소품 면 방향
          }))
        : [],
      relation_anchors: normalizeRelationAnchors(s.relation_anchors),
      containment_anchors: normalizeContainmentAnchors(s.containment_anchors),
      // v1.4.0
      prop_visual_content_overrides: (s.prop_visual_content_overrides && typeof s.prop_visual_content_overrides === 'object') ? s.prop_visual_content_overrides : {},
      scenePropOverrides: (s.scenePropOverrides && typeof s.scenePropOverrides === 'object')
        ? Object.fromEntries(
            Object.entries(s.scenePropOverrides).map(([propId, override]) => ([
              propId,
              {
                ...(override && typeof override === 'object' ? override : {}),
                locationAnchor: typeof override?.locationAnchor === 'string'
                  ? override.locationAnchor.trim()
                  : (typeof override?.location_anchor === 'string' ? override.location_anchor.trim() : ''),
              },
            ]))
          )
        : {},
      focusCharacters: sanitizedFocusCharacters,
      supportingCharacters: sanitizedSupportingCharacters,
      offscreenCharacters: sanitizedOffscreenCharacters,
      backgroundPresence: sanitizedBackgroundPresence,
      debug: parserDebugPayload,
      render_state: (s.render_state && typeof s.render_state === 'object') ? s.render_state : null,
      validation: (s.validation && typeof s.validation === 'object') ? s.validation : null,
      promptUserEdited: s.promptUserEdited ?? false,
      authorityStatus: (() => {
        const explicitStatus = normalizeSceneAuthorityStatus(s.authorityStatus, '')
        if (explicitStatus) return explicitStatus
        if (s.sceneContextNeedsRefresh) return 'suggestion'
        return sceneHasText(s) ? 'authoritative' : 'suggestion'
      })(),
      boundarySource: normalizeBoundarySource(s.boundarySource ?? s.boundary_source, 'legacy'),
      contextDirtyFields: normalizeDirtyFields(
        s.contextDirtyFields
        ?? s.context_dirty_fields
        ?? (s.sceneContextNeedsRefresh ? ['summary', 'setting', 'timeOfDay', 'visualPromptSeed'] : [])
      ),
      reviewRequiredFields: normalizeReviewRequiredFields(
        s.reviewRequiredFields
        ?? s.review_required_fields
        ?? buildSceneReviewRequiredFields({
          ...s,
          focusCharacters: sanitizedFocusCharacters,
          supportingCharacters: sanitizedSupportingCharacters,
          offscreenCharacters: sanitizedOffscreenCharacters,
          backgroundPresence: sanitizedBackgroundPresence,
        })
      ),
      contextRefreshAttemptCount: Number.isFinite(Number(s.contextRefreshAttemptCount))
        ? Number(s.contextRefreshAttemptCount)
        : (Number.isFinite(Number(s.context_refresh_attempt_count)) ? Number(s.context_refresh_attempt_count) : 0),
      lastRefreshFailureSignature: s.lastRefreshFailureSignature || s.last_refresh_failure_signature || '',
      consecutiveRefreshFailureCount: Number.isFinite(Number(s.consecutiveRefreshFailureCount))
        ? Number(s.consecutiveRefreshFailureCount)
        : (Number.isFinite(Number(s.consecutive_refresh_failure_count)) ? Number(s.consecutive_refresh_failure_count) : 0),
      lastRefreshStatus: normalizeRefreshStatus(
        s.lastRefreshStatus ?? s.last_refresh_status,
        inferSceneRefreshStatus({
          ...s,
          focusCharacters: sanitizedFocusCharacters,
          supportingCharacters: sanitizedSupportingCharacters,
          offscreenCharacters: sanitizedOffscreenCharacters,
          backgroundPresence: sanitizedBackgroundPresence,
        })
      ),
    }
  }).map((scene) => ({
    ...scene,
    reviewRequiredFields: normalizeReviewRequiredFields(
      scene.authorityStatus === 'suggestion'
        ? buildSceneReviewRequiredFields(scene)
        : scene.reviewRequiredFields
    ),
    sceneContextNeedsRefresh: scene.contextDirtyFields.length > 0,
  }))

  return recomputeProjectRenderStates(migrated)
}

function PreflightWarningModal({ report, onProceed, onClose }) {
  const visibleIssues = report?.userFacingIssues || []
  const internalIssues = report?.internalIssues || []
  const groupedWarnings = report?.internalGroupedWarnings || []
  const summary = report?.summary || { errorCount: 0, warningCount: 0, infoCount: 0 }
  const userFacingInfo = report?.userFacingInfo || []
  const variantAudits = (report?.variantAudits || [])
    .map((audit) => ({
      ...audit,
      variants: (audit.variants || []).filter((variant) => variant.verdict === 'non-activatable'),
    }))
    .filter((audit) => audit.variants.length > 0)
  const allowProceed = summary.errorCount === 0
  const visibleBlockingCount = visibleIssues.filter((issue) => issue.blocking).length
  const visibleCautionCount = visibleIssues.filter((issue) => !issue.blocking).length
  const hasInternalDiagnostics = groupedWarnings.length > 0 || variantAudits.length > 0 || internalIssues.length > 0

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-gray-900 border border-amber-700/50 rounded-2xl p-6 w-full max-w-lg mx-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 mb-1">
          <svg className="w-4 h-4 text-amber-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          <h2 className="text-sm font-semibold text-amber-300">스튜디오 진입 전 validation 요약</h2>
        </div>
        <p className="text-xs text-gray-500 mb-4">
          {allowProceed
            ? 'Step5 진입은 허용되지만, blocking error가 있는 씬은 생성이 차단됩니다.'
            : 'authoritative promotion error가 남아 있어 아직 Step5로 진행할 수 없습니다.'}
        </p>
        <div className="flex gap-2 mb-4 text-xs">
          <span className={`px-2.5 py-1 rounded-full border ${visibleBlockingCount > 0 ? 'bg-red-900/30 border-red-700/40 text-red-300' : 'bg-gray-800 border-gray-700 text-gray-500'}`}>
            차단 {visibleBlockingCount}
          </span>
          <span className={`px-2.5 py-1 rounded-full border ${visibleCautionCount > 0 ? 'bg-amber-900/30 border-amber-700/40 text-amber-300' : 'bg-gray-800 border-gray-700 text-gray-500'}`}>
            안내 {visibleCautionCount}
          </span>
          <span className={`px-2.5 py-1 rounded-full border ${userFacingInfo.length > 0 ? 'bg-sky-900/30 border-sky-700/40 text-sky-300' : 'bg-gray-800 border-gray-700 text-gray-500'}`}>
            자동 처리 {userFacingInfo.length}
          </span>
        </div>
        {userFacingInfo.length > 0 && (
          <div className="mb-4">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-300 mb-2">자동 처리 안내</div>
            <ul className="space-y-2 pr-1">
              {userFacingInfo.map((item) => (
                <li key={item.id} className="rounded-lg px-3 py-2 border border-sky-700/30 bg-sky-900/20 text-xs text-sky-100/90">
                  <div className="font-medium text-sky-200">{item.label}</div>
                  {item.detail && (
                    <div className="mt-1 text-[11px] text-sky-300/80">{item.detail}</div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        <ul className="space-y-2 mb-5 max-h-56 overflow-y-auto pr-1">
          {visibleIssues.map((issue, i) => (
            <li
              key={`${issue.sceneId || 'scene'}_${issue.code}_${i}`}
              className={`flex items-start gap-2 text-xs rounded-lg px-3 py-2 border ${
                issue.blocking
                  ? 'text-red-200/90 bg-red-900/20 border-red-700/30'
                  : 'text-amber-200/80 bg-amber-900/20 border-amber-700/30'
              }`}
            >
              <span className={`${issue.blocking ? 'text-red-400' : 'text-amber-500'} mt-0.5 flex-shrink-0`}>•</span>
              <div className="min-w-0">
                <div className="font-medium text-gray-100">{issue.sceneLabel}</div>
                <div>{issue.message}</div>
              </div>
            </li>
          ))}
        </ul>
        {hasInternalDiagnostics && (
          <details className="mb-5 rounded-xl border border-gray-800 bg-gray-950/70 px-3 py-3">
            <summary className="cursor-pointer list-none text-xs font-semibold text-gray-300">
              고급 진단 보기
            </summary>
            <div className="mt-3 space-y-4">
              {groupedWarnings.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-300 mb-2">Internal grouped diagnostics</div>
                  <ul className="space-y-2 max-h-36 overflow-y-auto pr-1">
                    {groupedWarnings.map((group) => (
                      <li key={group.code} className="rounded-lg px-3 py-2 border border-amber-700/30 bg-amber-900/20 text-xs text-amber-100/90">
                        <div className="font-medium text-amber-200">{group.groupedMessage}</div>
                        <div className="mt-1 text-[11px] text-amber-300/80">
                          {group.classification} · {group.sceneLabels.join(', ')}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {variantAudits.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-300 mb-2">Variant diagnostics</div>
                  <ul className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {variantAudits.map((audit) => (
                      audit.variants.map((variant) => (
                        <li key={`${audit.characterId}_${variant.variantId}`} className="rounded-lg px-3 py-2 border border-amber-700/30 bg-amber-900/20 text-xs text-amber-100/90">
                          <div className="font-medium text-gray-100">{audit.characterName} · {variant.variantId || 'variant'}</div>
                          <div>explicit assignment: {variant.explicitAssignment ? 'yes' : 'no'}</div>
                          <div>activationEvidence: {variant.hasActivationEvidence ? 'yes' : 'no'}</div>
                          <div>top-level setting/time match: {variant.hasTopLevelAuthorityMatch ? 'yes' : 'no'}</div>
                          <div>usable continuityMode: {variant.hasUsableContinuityMode ? 'yes' : 'no'}</div>
                          <div className="text-amber-300 mt-1">verdict: {variant.verdict}</div>
                        </li>
                      ))
                    ))}
                  </ul>
                </div>
              )}
              {internalIssues.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-300 mb-2">Internal issue list</div>
                  <ul className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {internalIssues.map((issue, i) => (
                      <li key={`${issue.sceneId || 'scene'}_${issue.code}_${i}`} className="rounded-lg px-3 py-2 border border-gray-800 bg-gray-900/80 text-xs text-gray-300">
                        <div className="font-medium text-gray-100">{issue.sceneLabel}</div>
                        <div>{issue.message}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </details>
        )}
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="text-sm px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 transition-colors">돌아가기</button>
          {allowProceed && (
            <button onClick={onProceed} className="text-sm px-5 py-2 rounded-xl bg-amber-700 hover:bg-amber-600 text-white font-medium transition-colors">그래도 진행</button>
          )}
        </div>
      </div>
    </div>
  )
}

function ApiKeyModal({ storedApiKey, onSave, onClose, envKeyActive }) {
  const [val, setVal] = useState(storedApiKey)
  const [show, setShow] = useState(false)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm mx-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-base font-semibold text-white mb-1">Gemini API 키 설정</h2>
        <p className="text-xs text-gray-500 mb-4">
          Google AI Studio에서 발급받은 API 키를 입력하세요.
          <br />
          키는 브라우저에만 저장되며 서버로 전송되지 않습니다.
          {envKeyActive && (
            <>
              <br />
              현재 `VITE_GEMINI_API_KEY`가 활성화되어 있어 저장 키는 fallback으로만 사용됩니다.
            </>
          )}
        </p>
        <div className="relative">
          <input type={show ? 'text' : 'password'} value={val} onChange={(e) => setVal(e.target.value)} placeholder="AIza..." className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-brand-500 pr-20" />
          <button onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-500 hover:text-gray-300 px-2 py-1">{show ? '숨기기' : '보기'}</button>
        </div>
        <div className="flex gap-2 mt-4 justify-end">
          <button onClick={onClose} className="text-sm px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300">취소</button>
          <button onClick={() => { onSave(val.trim()); onClose() }} className="text-sm px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-medium">저장</button>
        </div>
      </div>
    </div>
  )
}

function ProjectExportModal({ payload, onClose }) {
  const [copyStatus, setCopyStatus] = useState('')
  if (!payload) return null

  const copyProjectJson = async () => {
    try {
      await navigator.clipboard.writeText(payload.fileContents)
      setCopyStatus('JSON을 클립보드에 복사했습니다.')
    } catch (error) {
      console.warn('project JSON clipboard copy failed:', error)
      setCopyStatus('아래 JSON을 직접 선택해 저장하세요.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-gray-900 border border-amber-700/50 rounded-2xl p-6 w-full max-w-3xl mx-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-white mb-1">프로젝트 JSON 내보내기</h2>
            <p className="text-xs text-amber-100/80">
              JSON을 복사해서 프로젝트 파일로 저장하세요.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-300 text-sm">닫기</button>
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          <button onClick={copyProjectJson} className="text-xs px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-200 hover:border-gray-500 transition-colors">
            JSON 복사
          </button>
          <span className="text-xs text-gray-400 self-center">{payload.fileName}</span>
        </div>
        {copyStatus && <p className="text-xs text-sky-200 mb-2">{copyStatus}</p>}
        <textarea
          readOnly
          value={payload.fileContents}
          className="w-full h-80 rounded-xl bg-gray-950 border border-gray-800 p-3 text-[11px] text-gray-300 font-mono"
        />
      </div>
    </div>
  )
}

export default function App() {
  const [currentStep, setCurrentStep] = useState(1)
  const [projectData, setProjectData] = useState(initialProjectData)
  const [storedApiKey, setStoredApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '')
  const [showApiModal, setShowApiModal] = useState(false)
  const [preflightReport, setPreflightReport] = useState(null)
  const [showPreflightModal, setShowPreflightModal] = useState(false)
  const [loadedProjectMeta, setLoadedProjectMeta] = useState(null)
  const [projectExportPayload, setProjectExportPayload] = useState(null)
  const [projectSaveMeta, setProjectSaveMeta] = useState(null)
  const loadFileRef = useRef(null)
  const apiKey = ENV_GEMINI_API_KEY || storedApiKey
  const credentialSource = ENV_GEMINI_API_KEY
    ? 'env'
    : (storedApiKey ? 'localStorage' : 'none')
  const keyPresence = Boolean(apiKey)

  const saveApiKey = (key) => {
    setStoredApiKey(key)
    localStorage.setItem('gemini_api_key', key)
  }

  const applyAuthoritativeProjectUpdate = useCallback((nextProjectData) => {
    setProjectData((previousProjectData) => {
      const candidate = typeof nextProjectData === 'function'
        ? nextProjectData(previousProjectData)
        : nextProjectData
      return recomputeProjectRenderStates(candidate)
    })
  }, [])

  const getInferredOpenStep = useCallback((rawProjectData) => {
    const explicitStep = Number(rawProjectData?._savedStep || rawProjectData?._lastSavedStep || 0)
    if (VALID_STEP_NUMBERS.has(explicitStep)) return explicitStep

    const scenes = Array.isArray(rawProjectData?.scenes) ? rawProjectData.scenes : []
    const hasAuthoritativeScene = scenes.some((scene) => normalizeSceneAuthorityStatus(scene?.authorityStatus) === 'authoritative')
    if (hasAuthoritativeScene) return 5
    if (scenes.length > 0) return 4
    if ((rawProjectData?.characters || []).length > 0 || (rawProjectData?.locations || []).length > 0) return 3
    if (typeof rawProjectData?.script === 'string' && rawProjectData.script.trim()) return 2
    return 1
  }, [])

  const closeProjectExportModal = useCallback(() => {
    setProjectExportPayload(null)
  }, [])

  const openProjectExportModal = useCallback((payload) => {
    setProjectExportPayload(payload)
  }, [])

  const saveProjectToFile = useCallback(async (step = currentStep) => {
    const fileName = `storyboard_${Date.now()}.json`
    const fileContents = JSON.stringify({
      ...projectData,
      _savedAt: new Date().toISOString(),
      _savedStep: step,
    }, null, 2)

    try {
      const response = await fetch('/__local_project_save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ fileName, fileContents }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok || !result?.ok || !result?.path || !result?.size) {
        throw new Error(result?.error || 'local project save failed')
      }
      setProjectSaveMeta({
        fileName,
        path: result.path,
        size: result.size,
      })
      return
    } catch (error) {
      console.warn('local project save unavailable; opening JSON export:', error)
    }

    openProjectExportModal({
      fileName,
      fileContents,
    })
  }, [currentStep, openProjectExportModal, projectData])

  const openProjectFilePicker = useCallback(() => {
    loadFileRef.current?.click()
  }, [])

  const handleProjectLoad = useCallback((event) => {
    const file = event.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (loadEvent) => {
      try {
        const rawProjectData = JSON.parse(loadEvent.target?.result || '{}')
        const migratedProject = migrateProjectData(rawProjectData)
        const nextStep = getInferredOpenStep(migratedProject)
        setProjectData(migratedProject)
        setCurrentStep(nextStep)
        setLoadedProjectMeta({
          fileName: file.name,
          openedStep: nextStep,
        })
      } catch (error) {
        console.error('project load failed:', error)
      }
    }

    reader.readAsText(file)
    event.target.value = ''
  }, [getInferredOpenStep])

  const handleStep4Next = (nextProjectData = projectData) => {
    const report = buildProjectValidationReport(nextProjectData)
    if (report.issues.length > 0) {
      setPreflightReport(report)
      setShowPreflightModal(true)
    } else {
      setCurrentStep(5)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      <header className="border-b border-gray-800 bg-gray-950/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-brand-500 to-purple-600 flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" />
              </svg>
            </div>
            <span className="font-bold text-sm text-white tracking-tight">AI Storyboard Studio</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-600 hidden sm:inline">Step {currentStep} — {STEP_NAMES[currentStep - 1]}</span>
            <button onClick={openProjectFilePicker} className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 hover:border-gray-600 transition-colors">프로젝트 불러오기</button>
            {projectData.scenes.length > 0 && (
              <button onClick={() => setCurrentStep(4)} className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 hover:border-gray-600 transition-colors">
                Step4 검토
              </button>
            )}
            {projectData.scenes.some((scene) => normalizeSceneAuthorityStatus(scene?.authorityStatus) === 'authoritative') && (
              <button onClick={() => setCurrentStep(5)} className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 hover:border-gray-600 transition-colors">
                Step5 검토
              </button>
            )}
            <button onClick={() => setShowApiModal(true)} className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-colors ${keyPresence ? 'bg-emerald-900/30 border-emerald-700/50 text-emerald-400 hover:bg-emerald-900/50' : 'bg-amber-900/30 border-amber-700/50 text-amber-400 hover:bg-amber-900/50 animate-pulse'}`}>
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
              {keyPresence ? 'API 연결됨' : 'API 키 필요'}
            </button>
            <button onClick={() => saveProjectToFile(currentStep)} className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 hover:border-gray-600 transition-colors">프로젝트 저장</button>
          </div>
        </div>
        <input ref={loadFileRef} type="file" accept=".json" className="hidden" onChange={handleProjectLoad} />
        <div className="max-w-4xl mx-auto px-4 pb-3">
          <div className="rounded-xl border border-gray-800 bg-gray-900/40 px-3 py-2 text-xs text-gray-300 flex flex-wrap gap-x-4 gap-y-1">
            <span>provider route: <span className="text-gray-400">{GEMINI_PROVIDER_ROUTE}</span></span>
            <span>credential source: <span className="text-gray-400">{credentialSource}</span></span>
            <span>key present: <span className="text-gray-400">{keyPresence ? 'yes' : 'no'}</span></span>
            <span>env (`VITE_GEMINI_API_KEY`) present: <span className="text-gray-400">{ENV_GEMINI_API_KEY ? 'yes' : 'no'}</span></span>
          </div>
        </div>
        {loadedProjectMeta && (
          <div className="max-w-4xl mx-auto px-4 pb-3">
            <div className="rounded-xl border border-sky-700/30 bg-sky-900/20 px-3 py-2 text-xs text-sky-100/90">
              {loadedProjectMeta.fileName} 불러오기 완료 · Step {loadedProjectMeta.openedStep}에서 검토를 이어갑니다.
            </div>
          </div>
        )}
        {projectSaveMeta && (
          <div className="max-w-4xl mx-auto px-4 pb-3">
            <div className="rounded-xl border border-emerald-700/30 bg-emerald-900/20 px-3 py-2 text-xs text-emerald-100/90">
              프로젝트 저장 완료 · {projectSaveMeta.path} · {projectSaveMeta.size.toLocaleString()} bytes
            </div>
          </div>
        )}
      </header>
      <div className="border-b border-gray-800/60 bg-gray-950">
        <StepIndicator currentStep={currentStep} />
      </div>
      <main className="flex-1 py-8">
        {currentStep === 1 && <Step1StyleSelect data={projectData} onChange={setProjectData} onNext={() => setCurrentStep(2)} />}
        {currentStep === 2 && <Step2ScriptInput data={projectData} onChange={setProjectData} onNext={() => setCurrentStep(3)} onPrev={() => setCurrentStep(1)} apiKey={apiKey} />}
        {currentStep === 3 && <Step3Analysis data={projectData} onChange={setProjectData} onNext={() => setCurrentStep(4)} onPrev={() => setCurrentStep(2)} apiKey={apiKey} />}
        {currentStep === 4 && <Step4ScriptEdit data={projectData} onChange={setProjectData} onNext={handleStep4Next} onPrev={() => setCurrentStep(3)} apiKey={apiKey} />}
        {currentStep === 5 && (
          <Step5Studio
            data={projectData}
            onChange={applyAuthoritativeProjectUpdate}
            onPrev={() => setCurrentStep(4)}
            onSaveProject={() => saveProjectToFile(5)}
            onRequestLoadProject={openProjectFilePicker}
            apiKey={apiKey}
          />
        )}
      </main>
      <div className="h-px bg-gradient-to-r from-transparent via-brand-500/20 to-transparent" />
      {showApiModal && (
        <ApiKeyModal
          storedApiKey={storedApiKey}
          envKeyActive={Boolean(ENV_GEMINI_API_KEY)}
          onSave={saveApiKey}
          onClose={() => setShowApiModal(false)}
        />
      )}
      {showPreflightModal && (
        <PreflightWarningModal
          report={preflightReport}
          onProceed={() => { setShowPreflightModal(false); setCurrentStep(5) }}
          onClose={() => setShowPreflightModal(false)}
        />
      )}
      {projectExportPayload && (
        <ProjectExportModal
          payload={projectExportPayload}
          onClose={closeProjectExportModal}
        />
      )}
    </div>
  )
}
