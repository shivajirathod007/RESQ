import { Request, Response } from 'express';
import { HazardService } from '../services/HazardService';

const hazardService = new HazardService();

export const getHazards = async (req: Request, res: Response) => {
    try {
        await hazardService.loadHazards(); // Refresh
        // Access private property via any or getter (need to add getter)
        // For now, just return mock response or implement getter
        // Let's add a getter to HazardService or just query DB directly here
        // Better to use service.
        // Assuming service has getHazards method
        // I'll update service later or just use model here for simplicity
        const { HazardModel } = require('../models');
        const hazards = await HazardModel.find({});
        res.json(hazards);
    } catch (error) {
        res.status(500).json({ error: 'Error fetching hazards' });
    }
};

export const createHazard = async (req: Request, res: Response) => {
    try {
        const hazard = await hazardService.addHazard(req.body);
        res.status(201).json(hazard);
    } catch (error) {
        res.status(500).json({ error: 'Error creating hazard' });
    }
};

export const generateHazard = async (req: Request, res: Response) => {
    try {
        const { type, lat, lon } = req.body;
        const hazard = await hazardService.generateRandomHazard(type, lat, lon);
        res.status(201).json(hazard);
    } catch (error) {
        console.error('Error generating hazard:', error);
        res.status(500).json({ error: 'Error generating hazard' });
    }
};
export const deleteHazard = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const success = await hazardService.deleteHazard(id);
        if (success) {
            res.status(200).json({ message: 'Hazard deleted successfully' });
        } else {
            res.status(404).json({ error: 'Hazard not found' });
        }
    } catch (error) {
        console.error('Error deleting hazard:', error);
        res.status(500).json({ error: 'Error deleting hazard' });
    }
};
