import { UserModel } from '../models/User';
import crypto from 'crypto';

export class AuthService {

    private hashPassword(password: string): string {
        return crypto.createHash('sha256').update(password).digest('hex');
    }

    public async register(username: string, password: string): Promise<any> {
        const existingUser = await UserModel.findOne({ username });
        if (existingUser) {
            throw new Error('Username already exists');
        }

        const passwordHash = this.hashPassword(password);
        const user = new UserModel({
            username,
            passwordHash,
            role: 'user' // Default role
        });

        await user.save();
        return { username: user.username, role: user.role };
    }

    public async login(username: string, password: string): Promise<any> {
        const user = await UserModel.findOne({ username });
        if (!user) {
            throw new Error('Invalid credentials');
        }

        const passwordHash = this.hashPassword(password);
        if (user.passwordHash !== passwordHash) {
            throw new Error('Invalid credentials');
        }

        // In a real app, return a JWT here. For now, just return user info.
        return { username: user.username, role: user.role };
    }
}
