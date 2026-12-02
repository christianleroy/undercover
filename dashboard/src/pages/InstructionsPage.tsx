import { api } from "../api";
import { usePoll } from "../usePoll";

export function InstructionsPage() {
  const { data, error } = usePoll(api.instructions, null);

  return (
    <>
      <h1>Agent instructions</h1>
      <p className="lede">
        Read only. The UnderCover Agent works every claim from these
        instructions.
      </p>
      {error && (
        <p className="alert" role="alert">
          Could not load the instructions: {error}
        </p>
      )}
      <article className="panel instructions">
        {data ? data.instructions : "Loading the instructions..."}
      </article>
    </>
  );
}
