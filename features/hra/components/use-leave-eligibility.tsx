"use client";

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { App } from "antd";
import { getMyLeaveEligibility } from "../services/hra-service";

/**
 * Guards "Apply leave": paid leave is for employees six months with the
 * company; before that, unpaid leave only.
 *
 * Returns a function to call in place of opening the leave form. An eligible
 * employee gets the form, and so does one not yet six months in (`unpaidOnly`:
 * the form then offers Unpaid alone and says why). Anyone else is told they
 * cannot apply. The API refuses the request as well, so this is the
 * explanation, not the rule.
 */
export function useLeaveApplyGate() {
  const { modal } = App.useApp();
  const { data } = useQuery({
    queryKey: ["my-leave-eligibility"],
    queryFn: getMyLeaveEligibility,
    staleTime: 5 * 60_000,
  });

  const guard = useCallback(
    (openForm: () => void) => {
      // Still loading, or the check failed: let the form open; the API has the
      // final say and its message is shown if it refuses.
      if (!data || data.eligible || data.unpaidOnly) {
        openForm();
        return;
      }
      modal.warning({
        title: "Not eligible for leave",
        content:
          data.message ??
          "You are not eligible to apply for leave yet. Please contact your administrator.",
        okText: "OK",
      });
    },
    [data, modal],
  );

  return { eligibility: data, guard, unpaidOnly: data?.unpaidOnly === true && !data.eligible };
}
