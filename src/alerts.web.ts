import type { AlertTarget } from './alerts';

// Web önizlemesinde telefon bildirimi yoktur.
export const setOpenChat = (_memberId: number) => {};
export const checkAlerts = async () => {};
export const alertsEnabled = async (): Promise<boolean | null> => false;
export const enableAlerts = async () => false;
export const disableAlerts = async () => {};
export const forgetAlerts = async () => {};
export const onAlertOpened = (_open: (target: AlertTarget) => void) => () => {};
