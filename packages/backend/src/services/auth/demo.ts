/**
 * Authentication Service Demo
 * Demonstrates how to use the authentication service
 * This file is for development/testing purposes only
 */

import { AuthenticationManager } from './AuthenticationManager';
import { ZendeskCredentials, SharePointCredentials } from '../../types';

async function demonstrateAuthenticationService() {
  console.log('🔐 Authentication Service Demo');
  console.log('================================\n');

  const authManager = new AuthenticationManager();

  // Example credentials (these would come from environment variables in real usage)
  const zendeskCredentials: ZendeskCredentials = {
    subdomain: 'demo-company',
    email: 'demo@example.com',
    apiToken: 'demo1234567890abcdef1234567890abcdef12'
  };

  const sharepointCredentials: SharePointCredentials = {
    tenantId: '12345678-1234-1234-1234-123456789012',
    clientId: '87654321-4321-4321-4321-210987654321',
    clientSecret: 'demo-client-secret',
    siteUrl: 'https://demo-tenant.sharepoint.com/sites/demo-site',
    libraryName: 'Documents'
  };

  try {
    // 1. Check initial authentication status
    console.log('1. Initial Authentication Status:');
    console.log(`   Zendesk: ${authManager.isAuthenticated('zendesk')}`);
    console.log(`   SharePoint: ${authManager.isAuthenticated('sharepoint')}\n`);

    // 2. Attempt Zendesk authentication
    console.log('2. Attempting Zendesk Authentication...');
    const zendeskResult = await authManager.authenticateZendesk(zendeskCredentials);
    console.log(`   Success: ${zendeskResult.success}`);
    if (!zendeskResult.success) {
      console.log(`   Error: ${zendeskResult.error}`);
    }
    console.log(`   Authenticated: ${authManager.isAuthenticated('zendesk')}\n`);

    // 3. Attempt SharePoint authentication
    console.log('3. Attempting SharePoint Authentication...');
    const sharepointResult = await authManager.authenticateSharePoint(sharepointCredentials);
    console.log(`   Success: ${sharepointResult.success}`);
    if (!sharepointResult.success) {
      console.log(`   Error: ${sharepointResult.error}`);
    }
    console.log(`   Authenticated: ${authManager.isAuthenticated('sharepoint')}\n`);

    // 4. Demonstrate credential validation
    console.log('4. Testing Credential Validation...');
    const invalidCredentials = {
      subdomain: '',
      email: 'invalid-email',
      apiToken: 'short'
    };
    
    const invalidResult = await authManager.authenticateZendesk(invalidCredentials);
    console.log(`   Invalid credentials rejected: ${!invalidResult.success}`);
    console.log(`   Validation error: ${invalidResult.error}\n`);

    // 5. Demonstrate credential clearing
    console.log('5. Clearing Credentials...');
    await authManager.clearCredentials('zendesk');
    await authManager.clearCredentials('sharepoint');
    console.log(`   Zendesk cleared: ${!authManager.isAuthenticated('zendesk')}`);
    console.log(`   SharePoint cleared: ${!authManager.isAuthenticated('sharepoint')}\n`);

    console.log('✅ Demo completed successfully!');

  } catch (error) {
    console.error('❌ Demo failed:', error);
  }
}

// Run the demo if this file is executed directly
if (require.main === module) {
  demonstrateAuthenticationService().catch(console.error);
}

export { demonstrateAuthenticationService };