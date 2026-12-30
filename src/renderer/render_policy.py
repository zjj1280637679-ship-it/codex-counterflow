"""Compile the departmental defaults and documented bounds into the standalone panel."""
from pathlib import Path
import json
import math

HERE=Path(__file__).resolve().parent
DATA=HERE.parent/'expressive'


def schema():
    result={}
    for department in ('field','tape','mount','source'):
        src=DATA/department
        defaults=json.loads((src/'defaults.json').read_text('utf8'))
        ranges=json.loads((src/'ranges.json').read_text('utf8'))
        for section,group in defaults.items():
            if section in result:
                raise ValueError('Duplicate owner: '+section)
            result[section]={}
            for field,value in group.items():
                name=section+'.'+field
                rule={'default':value}
                if type(value) is not bool:
                    low,high,*kind=ranges.pop(name)
                    if not math.isfinite(value) or not low<=value<=high or kind not in ([],['int']):
                        raise ValueError('Invalid default or datatype: '+name)
                    if kind and type(value) is not int:
                        raise ValueError('Expected integer: '+name)
                    rule.update(min=low,max=high,integer=bool(kind))
                result[section][field]=rule
        if ranges:
            raise ValueError('Orphan bounds: '+str(ranges))
    return result


def assemble():
    spec=json.dumps(schema(),ensure_ascii=False,allow_nan=False,separators=(',',':')).replace('<','\\u003c')
    return (HERE/'policy.js').read_text('utf8').replace('/* POLICY_SCHEMA */',spec)
