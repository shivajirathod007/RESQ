import { Request, Response } from 'express';
import { RoutingService } from '../services/RoutingService';
import fs from 'fs';

const routingService = new RoutingService();

export const getRoute = async (req: Request, res: Response) => {
    try {
        const { startLat, startLon, endLat, endLon } = req.query;

        if (!startLat || !startLon || !endLat || !endLon) {
            return res.status(400).json({ error: 'Missing coordinates' });
        }

        fs.appendFileSync('debug_log.txt', `[RoutingController] Request: Start(${startLat}, ${startLon}) -> End(${endLat}, ${endLon})\n`);

        const result = await routingService.findPath(
            parseFloat(startLat as string),
            parseFloat(startLon as string),
            parseFloat(endLat as string),
            parseFloat(endLon as string)
        );

        fs.appendFileSync('debug_log.txt', `[RoutingController] Result: ${JSON.stringify(result)}\n`);

        if (!result) {
            fs.appendFileSync('debug_log.txt', '[RoutingController] No path found.\n');
            return res.status(404).json({ error: 'No path found' });
        }

        res.json(result);
    } catch (error) {
        fs.appendFileSync('debug_log.txt', `[RoutingController] Error: ${error}\n`);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getGraph = (req: Request, res: Response) => {
    try {
        const graph = routingService.getGraphData();
        res.json(graph);
    } catch (error) {
        res.status(500).json({ error: 'Error fetching graph' });
    }
};
