import { EdgeModel, IEdge, EventModel } from '../models';

export class ReliabilityService {
    private static DECAY_PERIOD = 3600 * 1000; // 1 hour
    private static BASE_RELIABILITY = 1.0;

    public async updateReliability(edgeId: string, reportType: 'PASS' | 'FAIL', source: string) {
        const edge = await EdgeModel.findById(edgeId);
        if (!edge) return;

        let newReliability = edge.reliability;
        const weight = this.getSourceWeight(source);

        if (reportType === 'FAIL') {
            newReliability = 0; // Immediate closure
            edge.status = 'closed';
        } else {
            // Bayesian update or simple weighted average
            // For now, simple boost
            newReliability = Math.min(1.0, edge.reliability + 0.2 * weight);
            edge.status = 'open';
        }

        edge.reliability = newReliability;
        edge.lastConfirmedAt = new Date();
        edge.history.push({ reliability: newReliability, timestamp: new Date() });
        await edge.save();
    }

    public getSourceWeight(source: string): number {
        switch (source) {
            case 'volunteer': return 0.8;
            case 'official': return 1.0;
            case 'satellite': return 0.6;
            default: return 0.5;
        }
    }

    public calculateDecayedReliability(edge: IEdge): number {
        const age = Date.now() - edge.lastConfirmedAt.getTime();
        const decay = Math.max(0, 1 - age / ReliabilityService.DECAY_PERIOD);
        return Math.max(0, edge.reliability * decay);
    }
}
