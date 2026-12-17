import { createIntegrationPool } from '../../server/integrationDb.js';
import { runOne } from '../../server/previewWorker.js';
if(process.env.D10_INTEGRATION_PREVIEW!=='1'||!process.env.D10_INTEGRATION_DATABASE_URL)throw new Error('Preview worker disabled');
const db=createIntegrationPool(process.env.D10_INTEGRATION_DATABASE_URL);
try {await runOne(db)} finally {await db.end()}
