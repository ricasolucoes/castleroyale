// O app não usa notificações push, mas o plugin automático do expo-notifications
// grava `aps-environment`, o que obrigaria a ligar Push no App ID da Apple.
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = (config) =>
  withEntitlementsPlist(config, (c) => {
    delete c.modResults['aps-environment'];
    return c;
  });
