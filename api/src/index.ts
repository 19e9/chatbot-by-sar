import app from './app.js';
import { config, connectDatabase } from './config/index.js';
import { logger } from './utils/logger.js';

async function main() {
    try {
        // Connect to database
        await connectDatabase();

        // Start server on all network interfaces (0.0.0.0) to allow mobile device connections
        const host = config.isDev ? '0.0.0.0' : 'localhost';
        app.listen(config.server.port, host, () => {
            logger.info(`🚀 Server running on http://${host}:${config.server.port}`);
            logger.info(`📱 WiFi network: http://[IP_ADDRESS]:${config.server.port}`);
            logger.info(`📝 Environment: ${config.isDev ? 'development' : 'production'}`);
        });
    } catch (error) {
        logger.error('Failed to start server:', error);
        process.exit(1);
    }
}

main();
