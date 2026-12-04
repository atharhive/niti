# Niti evaluation report

- **20 clients** processed by the deterministic pipeline
- **5/5 planted mismatches caught** (recall 100%, precision 100%)
- **100% fields correct** (parser output exactly matches ground truth)
- **~0.00 min per client automatically** vs ~45 min manually

## Pipeline time per client

```
client_01 ############################### 0.27s
client_02 ######################## 0.21s
client_03 ######################## 0.20s
client_04 ####################### 0.20s
client_05 ####################### 0.20s
client_06 ######################## 0.20s
client_07 ############################## 0.25s
client_08 ####################### 0.20s
client_09 ######################## 0.20s
client_10 ######################## 0.21s
client_11 ######################### 0.21s
client_12 ######################## 0.20s
client_13 ####################### 0.20s
client_14 ###################### 0.19s
client_15 ######################## 0.21s
client_16 ######################################## 0.34s
client_17 ####################### 0.20s
client_18 ####################### 0.20s
client_19 ###################### 0.19s
client_20 ######################## 0.21s
```

All detections exact; all parser fields matched ground truth.
