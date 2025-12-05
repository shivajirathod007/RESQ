import mongoose, { Schema, Document } from 'mongoose';
export * from './User';

// Node Model
export interface INode extends Document {
    nodeId: string;
    lat: number;
    lon: number;
}
const NodeSchema: Schema = new Schema({
    nodeId: { type: String, required: true, unique: true },
    lat: { type: Number, required: true },
    lon: { type: Number, required: true },
});
export const NodeModel = mongoose.model<INode>('Node', NodeSchema);

// Edge Model
export interface IEdge extends Document {
    u: string; // Start Node ID
    v: string; // End Node ID
    distance: number;
    reliability: number; // 0 to 1
    status: 'open' | 'closed' | 'unknown';
    lastConfirmedAt: Date;
    history: { reliability: number; timestamp: Date }[];
}
const EdgeSchema: Schema = new Schema({
    u: { type: String, required: true, index: true },
    v: { type: String, required: true, index: true },
    distance: { type: Number, required: true },
    reliability: { type: Number, default: 1.0 },
    status: { type: String, enum: ['open', 'closed', 'unknown'], default: 'open' },
    lastConfirmedAt: { type: Date, default: Date.now },
    history: [{ reliability: Number, timestamp: Date }],
});
EdgeSchema.index({ u: 1, v: 1 }, { unique: true });
export const EdgeModel = mongoose.model<IEdge>('Edge', EdgeSchema);

// Shelter Model
export interface IShelter extends Document {
    name: string;
    location: { lat: number; lng: number };
    capacity: number;
    open: boolean;
}
const ShelterSchema: Schema = new Schema({
    name: { type: String, required: true },
    location: {
        lat: { type: Number, required: true },
        lng: { type: Number, required: true },
    },
    capacity: { type: Number, required: true },
    open: { type: Boolean, default: true },
});
export const ShelterModel = mongoose.model<IShelter>('Shelter', ShelterSchema);

// Hazard Model
export interface IHazard extends Document {
    name: string;
    riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
    geometry: { type: string; coordinates: number[][][] }; // GeoJSON Polygon
}
const HazardSchema: Schema = new Schema({
    name: { type: String, required: true },
    riskLevel: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM' },
    geometry: {
        type: { type: String, enum: ['Polygon'], required: true },
        coordinates: { type: [[[Number]]], required: true },
    },
});
export const HazardModel = mongoose.model<IHazard>('Hazard', HazardSchema);

// Event Model (Volunteer Reports)
export interface IEvent extends Document {
    type: 'PASS' | 'FAIL';
    location: { lat: number; lng: number };
    edgeId?: string; // Optional link to edge
    timestamp: Date;
    source: 'volunteer' | 'official' | 'satellite';
}
const EventSchema: Schema = new Schema({
    type: { type: String, enum: ['PASS', 'FAIL'], required: true },
    location: {
        lat: { type: Number, required: true },
        lng: { type: Number, required: true },
    },
    edgeId: { type: String },
    timestamp: { type: Date, default: Date.now },
    source: { type: String, enum: ['volunteer', 'official', 'satellite'], default: 'volunteer' },
});
export const EventModel = mongoose.model<IEvent>('Event', EventSchema);
