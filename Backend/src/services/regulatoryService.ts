import type {
  AffectedProvision,
  AmendmentOperation,
  IDatabaseAdapter,
  InstrumentApplicability,
  InstrumentRelationship,
  InstrumentType,
  RegulatoryInstrument,
  RegulatorySeries,
  RelationshipType,
} from '../types/domain.js';
import { AppError } from '../middleware/errorHandler.js';

export interface RelatedInstrumentView {
  instrument: RegulatoryInstrument;
  relationship: InstrumentRelationship;
  direction: 'outgoing' | 'incoming';
  affectedProvisions: AffectedProvision[];
  applicability: InstrumentApplicability[];
  isApplicableOnDate: boolean;
}

export class RegulatoryService {
  constructor(private readonly db: IDatabaseAdapter) {}

  async createSeries(
    input: {
      name: string;
      code: string;
      jurisdiction?: string | null;
      description?: string | null;
    },
    actorUserId: string | null = null,
  ): Promise<RegulatorySeries> {
    const series = await this.db.createRegulatorySeries({
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      jurisdiction: input.jurisdiction ?? null,
      description: input.description ?? null,
    });

    await this.db.createAuditLog({
      actorUserId,
      action: 'regulatory_series.create',
      resourceType: 'regulatory_series',
      resourceId: series.id,
      details: { name: series.name, code: series.code },
      ipAddress: null,
    });

    return series;
  }

  async listSeries(): Promise<RegulatorySeries[]> {
    return this.db.listRegulatorySeries();
  }

  async createInstrument(
    input: {
      seriesId?: string | null;
      documentId: string;
      documentVersionId?: string | null;
      instrumentType: InstrumentType;
      title: string;
      referenceNumber?: string | null;
      issuingAuthority?: string | null;
      publicationDate?: string | null;
      effectiveFrom?: string | null;
      effectiveTo?: string | null;
      supersessionDate?: string | null;
      jurisdiction?: string | null;
      applicabilityNotes?: string | null;
      reviewStatus?: 'pending' | 'approved' | 'rejected';
    },
    actorUserId: string | null = null,
  ): Promise<RegulatoryInstrument> {
    const doc = await this.db.getDocumentById(input.documentId);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Linked document not found');
    }

    if (input.documentVersionId) {
      const ver = await this.db.getDocumentVersionById(input.documentVersionId);
      if (!ver || ver.documentId !== input.documentId) {
        throw new AppError(404, 'VERSION_NOT_FOUND', 'Linked document version not found');
      }
    }

    const reviewStatus = input.reviewStatus ?? 'pending';
    const instrument = await this.db.createRegulatoryInstrument({
      seriesId: input.seriesId ?? null,
      documentId: input.documentId,
      documentVersionId: input.documentVersionId ?? null,
      instrumentType: input.instrumentType,
      title: input.title.trim(),
      referenceNumber: input.referenceNumber ?? doc.referenceNumber ?? null,
      issuingAuthority: input.issuingAuthority ?? doc.issuingAuthority ?? null,
      publicationDate: input.publicationDate ?? null,
      effectiveFrom: input.effectiveFrom ?? null,
      effectiveTo: input.effectiveTo ?? null,
      supersessionDate: input.supersessionDate ?? null,
      jurisdiction: input.jurisdiction ?? null,
      applicabilityNotes: input.applicabilityNotes ?? null,
      reviewStatus,
      approvedBy: reviewStatus === 'approved' ? actorUserId : null,
      approvedAt: reviewStatus === 'approved' ? new Date().toISOString() : null,
    });

    await this.db.createAuditLog({
      actorUserId,
      action: 'regulatory_instrument.create',
      resourceType: 'regulatory_instrument',
      resourceId: instrument.id,
      details: {
        instrumentType: instrument.instrumentType,
        documentId: instrument.documentId,
        seriesId: instrument.seriesId,
      },
      ipAddress: null,
    });

    return instrument;
  }

  async getInstrumentById(id: string): Promise<RegulatoryInstrument> {
    const inst = await this.db.getRegulatoryInstrumentById(id);
    if (!inst) {
      throw new AppError(404, 'INSTRUMENT_NOT_FOUND', 'Regulatory instrument not found');
    }
    return inst;
  }

  async listInstruments(filter?: {
    seriesId?: string;
    documentId?: string;
    instrumentType?: InstrumentType;
  }): Promise<RegulatoryInstrument[]> {
    return this.db.listRegulatoryInstruments(filter);
  }

  async reviewInstrument(
    id: string,
    status: 'approved' | 'rejected',
    actorUserId: string | null,
  ): Promise<RegulatoryInstrument> {
    await this.getInstrumentById(id);
    const updated = await this.db.updateRegulatoryInstrument(id, {
      reviewStatus: status,
      approvedBy: status === 'approved' ? actorUserId : null,
      approvedAt: status === 'approved' ? new Date().toISOString() : null,
    });
    if (!updated) {
      throw new AppError(404, 'INSTRUMENT_NOT_FOUND', 'Regulatory instrument not found');
    }

    await this.db.createAuditLog({
      actorUserId,
      action: `regulatory_instrument.${status}`,
      resourceType: 'regulatory_instrument',
      resourceId: id,
      details: { reviewStatus: status },
      ipAddress: null,
    });

    return updated;
  }

  async createRelationship(
    input: {
      sourceInstrumentId: string;
      targetInstrumentId: string;
      relationshipType: RelationshipType;
      description?: string | null;
      effectiveFrom?: string | null;
      effectiveTo?: string | null;
    },
    actorUserId: string | null = null,
  ): Promise<InstrumentRelationship> {
    if (input.sourceInstrumentId === input.targetInstrumentId) {
      throw new AppError(400, 'INVALID_RELATIONSHIP', 'An instrument cannot link to itself');
    }
    await this.getInstrumentById(input.sourceInstrumentId);
    await this.getInstrumentById(input.targetInstrumentId);

    const rel = await this.db.createInstrumentRelationship({
      sourceInstrumentId: input.sourceInstrumentId,
      targetInstrumentId: input.targetInstrumentId,
      relationshipType: input.relationshipType,
      description: input.description ?? null,
      effectiveFrom: input.effectiveFrom ?? null,
      effectiveTo: input.effectiveTo ?? null,
      createdBy: actorUserId,
    });

    await this.db.createAuditLog({
      actorUserId,
      action: 'instrument_relationship.create',
      resourceType: 'instrument_relationship',
      resourceId: rel.id,
      details: {
        sourceInstrumentId: rel.sourceInstrumentId,
        targetInstrumentId: rel.targetInstrumentId,
        relationshipType: rel.relationshipType,
      },
      ipAddress: null,
    });

    return rel;
  }

  async addAffectedProvision(
    input: {
      amendmentInstrumentId: string;
      targetInstrumentId: string;
      chapterRef?: string | null;
      sectionRef?: string | null;
      clauseRef?: string | null;
      tableRef?: string | null;
      operation: AmendmentOperation;
      summary?: string | null;
      effectiveFrom?: string | null;
      effectiveTo?: string | null;
    },
    actorUserId: string | null = null,
  ): Promise<AffectedProvision> {
    await this.getInstrumentById(input.amendmentInstrumentId);
    await this.getInstrumentById(input.targetInstrumentId);

    const prov = await this.db.createAffectedProvision({
      amendmentInstrumentId: input.amendmentInstrumentId,
      targetInstrumentId: input.targetInstrumentId,
      chapterRef: input.chapterRef ?? null,
      sectionRef: input.sectionRef ?? null,
      clauseRef: input.clauseRef ?? null,
      tableRef: input.tableRef ?? null,
      operation: input.operation,
      summary: input.summary ?? null,
      effectiveFrom: input.effectiveFrom ?? null,
      effectiveTo: input.effectiveTo ?? null,
    });

    await this.db.createAuditLog({
      actorUserId,
      action: 'affected_provision.create',
      resourceType: 'affected_provision',
      resourceId: prov.id,
      details: {
        amendmentInstrumentId: prov.amendmentInstrumentId,
        targetInstrumentId: prov.targetInstrumentId,
        sectionRef: prov.sectionRef,
        operation: prov.operation,
      },
      ipAddress: null,
    });

    return prov;
  }

  async addApplicability(input: {
    instrumentId: string;
    category?: string | null;
    jurisdiction?: string | null;
    conditionText: string;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
  }): Promise<InstrumentApplicability> {
    await this.getInstrumentById(input.instrumentId);
    return this.db.createInstrumentApplicability({
      instrumentId: input.instrumentId,
      category: input.category ?? null,
      jurisdiction: input.jurisdiction ?? null,
      conditionText: input.conditionText.trim(),
      effectiveFrom: input.effectiveFrom ?? null,
      effectiveTo: input.effectiveTo ?? null,
    });
  }

  isInstrumentApplicableOnDate(instrument: RegulatoryInstrument, asOfDate: string): boolean {
    if (instrument.effectiveFrom && asOfDate < instrument.effectiveFrom) {
      return false;
    }
    if (instrument.effectiveTo && asOfDate > instrument.effectiveTo) {
      return false;
    }
    if (instrument.supersessionDate && asOfDate >= instrument.supersessionDate) {
      return false;
    }
    return true;
  }

  async getRelatedInstrumentsForDocument(
    documentId: string,
    authorizedDocumentIds?: Set<string>,
    asOfDate?: string,
  ): Promise<RelatedInstrumentView[]> {
    const instruments = await this.db.listRegulatoryInstruments({ documentId });
    if (instruments.length === 0) {
      return [];
    }

    const checkDate = asOfDate ?? new Date().toISOString().slice(0, 10);
    const seen = new Set<string>();
    const results: RelatedInstrumentView[] = [];

    for (const baseInst of instruments) {
      const rels = await this.db.listInstrumentRelationships(baseInst.id);
      for (const rel of rels) {
        const isOutgoing = rel.sourceInstrumentId === baseInst.id;
        const otherId = isOutgoing ? rel.targetInstrumentId : rel.sourceInstrumentId;
        const dedupKey = `${rel.id}:${otherId}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);

        const otherInst = await this.db.getRegulatoryInstrumentById(otherId);
        if (!otherInst) continue;

        // Enforce document permissions: never expose unauthorized amendments or special orders
        if (authorizedDocumentIds && !authorizedDocumentIds.has(otherInst.documentId)) {
          continue;
        }

        const affectedProvisions = await this.db.listAffectedProvisions(
          isOutgoing
            ? { amendmentInstrumentId: baseInst.id, targetInstrumentId: otherInst.id }
            : { amendmentInstrumentId: otherInst.id, targetInstrumentId: baseInst.id },
        );
        const applicability = await this.db.listInstrumentApplicability(otherInst.id);

        results.push({
          instrument: otherInst,
          relationship: rel,
          direction: isOutgoing ? 'outgoing' : 'incoming',
          affectedProvisions,
          applicability,
          isApplicableOnDate: this.isInstrumentApplicableOnDate(otherInst, checkDate),
        });
      }
    }

    return results;
  }

  async getRegulatoryTimeline(
    seriesId: string,
    asOfDate?: string,
  ): Promise<
    Array<{
      instrument: RegulatoryInstrument;
      isApplicableOnDate: boolean;
      relationships: InstrumentRelationship[];
      affectedProvisions: AffectedProvision[];
    }>
  > {
    const checkDate = asOfDate ?? new Date().toISOString().slice(0, 10);
    const instruments = await this.db.listRegulatoryInstruments({ seriesId });

    const sorted = [...instruments].sort((a, b) => {
      const da = a.effectiveFrom ?? a.publicationDate ?? a.createdAt;
      const dbDate = b.effectiveFrom ?? b.publicationDate ?? b.createdAt;
      return da.localeCompare(dbDate);
    });

    const timeline = [];
    for (const inst of sorted) {
      const relationships = await this.db.listInstrumentRelationships(inst.id);
      const affectedByThis = await this.db.listAffectedProvisions({
        amendmentInstrumentId: inst.id,
      });
      const affectingThis = await this.db.listAffectedProvisions({
        targetInstrumentId: inst.id,
      });
      timeline.push({
        instrument: inst,
        isApplicableOnDate: this.isInstrumentApplicableOnDate(inst, checkDate),
        relationships,
        affectedProvisions: [...affectedByThis, ...affectingThis],
      });
    }

    return timeline;
  }
}
