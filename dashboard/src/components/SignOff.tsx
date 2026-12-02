import { useState, type SubmitEvent } from "react";
import { api } from "../api";
import { money } from "../format";
import { usePoll } from "../usePoll";

const once = () => null;

interface Props {
  claimId: string;
  payout: number;
  onSignedOff: () => void;
}

export function SignOff({ claimId, payout, onSignedOff }: Readonly<Props>) {
  const { data: handlers } = usePoll(api.handlers, once);
  const [handlerId, setHandlerId] = useState("");
  const [error, setError] = useState("");

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    api.signOff(claimId, handlerId).then(onSignedOff, (e: unknown) => {
      setError(e instanceof Error ? e.message : String(e));
    });
  };

  return (
    <form className="sign-off" onSubmit={submit}>
      <label htmlFor="handler">Signing off as</label>
      <select
        id="handler"
        value={handlerId}
        onChange={(event) => {
          setHandlerId(event.target.value);
        }}
      >
        <option value="">Choose a handler</option>
        {handlers?.map((handler) => (
          <option key={handler.handler_id} value={handler.handler_id}>
            {handler.name}, {handler.role}
          </option>
        ))}
      </select>
      <button className="button" type="submit" disabled={handlerId === ""}>
        Sign off and pay {money(payout)}
      </button>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
