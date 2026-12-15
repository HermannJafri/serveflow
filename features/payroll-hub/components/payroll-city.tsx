"use client";

import { createContext, useContext } from "react";

/**
 * The city the payroll screens are narrowed to, or undefined for every city
 * the viewer may see. The backend keeps a city HR to their own cities either
 * way; this is the filter on top, for anyone who sees more than one.
 */
export const PayrollCityContext = createContext<number | undefined>(undefined);

export const usePayrollCity = () => useContext(PayrollCityContext);
