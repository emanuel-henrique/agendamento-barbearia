import type { FastifyInstance } from 'fastify';
import { requireTenant } from '../../lib/auth.js';
import { appointmentRoutes } from './appointments.js';
import { serviceRoutes } from './services.js';
import { barberRoutes } from './barbers.js';
import { reportRoutes } from './reports.js';
import { settingsRoutes } from './settings.js';
import { customerRoutes, planRoutes, subscriptionRoutes } from './customers.js';

/**
 * Painel administrativo. Todas as rotas exigem JWT e usam request.user.tenantId
 * para isolar os dados de cada barbearia.
 */
export async function adminRoutes(app: FastifyInstance) {
  app.addHook('onRequest', requireTenant);
  app.register(appointmentRoutes, { prefix: '/appointments' });
  app.register(serviceRoutes, { prefix: '/services' });
  app.register(barberRoutes, { prefix: '/barbers' });
  app.register(reportRoutes, { prefix: '/reports' });
  app.register(settingsRoutes, { prefix: '/settings' });
  app.register(customerRoutes, { prefix: '/customers' });
  app.register(planRoutes, { prefix: '/plans' });
  app.register(subscriptionRoutes, { prefix: '/subscriptions' });
}
