# Niti evaluation report

- **20 clients** processed by the deterministic pipeline
- **5/5 planted mismatches caught** (recall 100%, precision 100%)
- **100% fields correct** (parser output exactly matches ground truth)
- **~0.01 min per client automatically** vs ~45 min manually

## Pipeline time per client

```
client_01 ######################## 0.39s
client_02 ################### 0.31s
client_03 ################### 0.30s
client_04 ############## 0.22s
client_05 ############### 0.24s
client_06 ############## 0.23s
client_07 ################## 0.30s
client_08 ################# 0.27s
client_09 ################ 0.25s
client_10 ############### 0.24s
client_11 ############### 0.24s
client_12 ####################### 0.37s
client_13 ################## 0.29s
client_14 ################ 0.25s
client_15 ################ 0.26s
client_16 ################################# 0.53s
client_17 ######################################## 0.64s
client_18 ########################### 0.44s
client_19 ################# 0.27s
client_20 ################ 0.25s
```

All detections exact; all parser fields matched ground truth.
