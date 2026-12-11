import { FilterLabel } from 'explorviz-frontend/src/components/left-panel/filter/filter-group';
import { FqnFilterOption } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import CreatableSelect from 'react-select/creatable';

export type { FqnFilterOption };

const EXAMPLE_INCLUSION_EXPRESSIONS: FqnFilterOption[] = [
  { value: 'com/example/**', label: 'com/example/**' },
  { value: 'com/*/service/*', label: 'com/*/service/*' },
  { value: 'regex:.*.java', label: 'regex:.*.java' },
];

const EXAMPLE_EXCLUSION_EXPRESSIONS: FqnFilterOption[] = [
  { value: '**/test/**', label: '**/test/**' },
  { value: 'regex:.*Test.java', label: 'regex:.*Test.java' },
];

interface FqnFilteringProps {
  readonly inclusionExpressions: readonly FqnFilterOption[];
  readonly exclusionExpressions: readonly FqnFilterOption[];
  readonly onInclusionChange: (expressions: readonly FqnFilterOption[]) => void;
  readonly onExclusionChange: (expressions: readonly FqnFilterOption[]) => void;
}

function ExpressionField({
  id,
  label,
  help,
  options,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  help: string;
  options: FqnFilterOption[];
  value: readonly FqnFilterOption[];
  onChange: (expressions: readonly FqnFilterOption[]) => void;
  placeholder: string;
}) {
  return (
    <div className="panel-row stacked">
      <FilterLabel name={label} description={help} htmlFor={id} />
      <CreatableSelect<FqnFilterOption, true>
        isMulti
        inputId={id}
        className="panel-creatable"
        classNamePrefix="panel-creatable"
        // Rendered outside the panel, whose card and scroll area would clip it
        menuPortalTarget={document.body}
        menuPlacement="auto"
        options={options}
        value={value}
        onChange={(newValue) => onChange(newValue)}
        getNewOptionData={(inputValue) => ({
          value: inputValue,
          label: inputValue,
        })}
        placeholder={placeholder}
        noOptionsMessage={() => 'Type an expression or select a default...'}
      />
    </div>
  );
}

export default function FqnFiltering({
  inclusionExpressions,
  exclusionExpressions,
  onInclusionChange,
  onExclusionChange,
}: FqnFilteringProps) {
  return (
    <>
      <ExpressionField
        id="fqn-inclusion-expressions"
        label="Inclusion Search Expressions"
        help="Limit visible buildings to those whose fully qualified name (FQN) matches at least one expression. Use glob patterns with '/' as separator (e.g. com/example/**), or prefix with 'regex:' for regular expressions. If empty, all buildings are included."
        options={EXAMPLE_INCLUSION_EXPRESSIONS}
        value={inclusionExpressions}
        onChange={onInclusionChange}
        placeholder="Include all"
      />
      <ExpressionField
        id="fqn-exclusion-expressions"
        label="Exclusion Search Expressions"
        help="Hide or remove buildings whose FQN matches any expression. Use glob patterns with '/' as separator, or prefix with 'regex:' for regular expressions. If empty, no buildings are excluded by FQN."
        options={EXAMPLE_EXCLUSION_EXPRESSIONS}
        value={exclusionExpressions}
        onChange={onExclusionChange}
        placeholder="Exclude none"
      />
    </>
  );
}
